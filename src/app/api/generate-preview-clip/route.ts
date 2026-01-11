import { NextResponse } from 'next/server'
import { doc, getDoc, updateDoc, serverTimestamp, runTransaction } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'

import { getCachedVideoPath } from '@/lib/videoCache'
import { withLimiter } from '@/lib/limiters'

type ProjectData = {
  videoUrl?: unknown
  structuredClips?: unknown
  renderedClips?: unknown
  transcript?: unknown
  stepAttempts?: unknown
  pipelineLock?: unknown
  status?: unknown
}

type StructuredClipLike = {
  startSec: number
  endSec: number
  preliminaryScore?: number
  hook?: unknown
  transcriptSnippet?: unknown
  keywords?: unknown
  reasons?: unknown
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

function escapeDrawtext(text: string): string {
  // Escape characters that break ffmpeg drawtext
  return String(text)
    .replace(/\\/g, '\\\\\\\\') // backslash
    .replace(/'/g, "\\\\'")
    .replace(/:/g, '\\\\\\\:')
    .replace(/\n/g, '\\\\\\\\\n')
}

function escapeAssText(text: string): string {
  return String(text)
    .replace(/\r/g, '')
    .replace(/\n/g, ' ')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
}

function secToAssTime(sec: number): string {
  const s = Number.isFinite(sec) ? Math.max(0, sec) : 0
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = Math.floor(s % 60)
  const cs = Math.floor((s - Math.floor(s)) * 100)
  const pad2 = (n: number) => String(n).padStart(2, '0')
  return `${h}:${pad2(m)}:${pad2(ss)}.${pad2(cs)}`
}

function buildAssSubtitles(args: {
  segments: Array<{
    startSec: number
    endSec: number
    text: string
    words?: Array<{ startSec: number; endSec: number; text: string }>
  }>
  clipStartSec: number
  clipEndSec: number
  keywords: string[]
}): string {
  const { segments, clipStartSec, clipEndSec } = args
  const kw = (Array.isArray(args.keywords) ? args.keywords : [])
    .map((k) => String(k || '').trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 8)

  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    'PlayResX: 1080',
    'PlayResY: 1920',
    'WrapStyle: 2',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    // PrimaryColour is BGR in ASS (&HBBGGRR&). OutlineColor black.
    // MarginV tuned for TikTok bottom safe area.
    'Style: Default,Arial,92,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,6,3,2,80,80,540,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ].join('\n')

  const lines: string[] = [header]

  const wordWeight = (w: string): number => {
    const clean = String(w || '').replace(/[^\p{L}\p{N}]+/gu, '')
    const n = clean.length
    return Math.max(1, Math.min(12, n))
  }

  for (const seg of segments) {
    const clipDur = clipEndSec - clipStartSec
    const segAbsStart = seg.startSec
    const segAbsEnd = seg.endSec
    if (!Number.isFinite(segAbsStart) || !Number.isFinite(segAbsEnd) || segAbsEnd <= segAbsStart) continue

    // Prefer true word timing when present.
    const hasWordTimes = Array.isArray(seg.words)
      && seg.words.length > 0
      && seg.words.every((w) => typeof w?.startSec === 'number' && typeof w?.endSec === 'number' && typeof w?.text === 'string')

    if (hasWordTimes) {
      const wordsAbs = (seg.words as Array<{ startSec: number; endSec: number; text: string }>)
        .filter((w) => Number.isFinite(w.startSec) && Number.isFinite(w.endSec) && w.endSec > w.startSec)
        .map((w) => ({
          startSec: w.startSec,
          endSec: w.endSec,
          text: escapeAssText(w.text),
        }))
        .filter((w) => w.endSec > clipStartSec && w.startSec < clipEndSec)
        .sort((a, b) => a.startSec - b.startSec)

      if (wordsAbs.length === 0) continue

      const groups: Array<Array<{ startSec: number; endSec: number; text: string }>> = []
      for (let i = 0; i < wordsAbs.length; i += 4) {
        groups.push(wordsAbs.slice(i, i + 4))
      }

      for (const g of groups) {
        if (g.length === 0) continue

        const gAbsStart = g[0].startSec
        const gAbsEnd = g[g.length - 1].endSec
        const gs = clamp(gAbsStart - clipStartSec, 0, clipDur)
        const ge = clamp(gAbsEnd - clipStartSec, 0, clipDur)
        if (ge <= gs) continue

        const groupText = g.map((x) => x.text).join(' ').trim()
        if (!groupText) continue

        let cursor = gs
        for (let wi = 0; wi < g.length; wi++) {
          const w = g[wi]
          const ws = clamp(w.startSec - clipStartSec, 0, clipDur)
          const we = clamp(w.endSec - clipStartSec, 0, clipDur)
          if (we <= ws) continue

          if (ws > cursor) {
            lines.push(`Dialogue: 0,${secToAssTime(cursor)},${secToAssTime(ws)},Default,,0,0,0,,{\\alpha&H00&\\c&H00FFFFFF&\\fscx100\\fscy100}${groupText}`)
          }

          const activeText = g
            .map((ww, j) => {
              if (j === wi) {
                return `{\\alpha&H00&\\c&H00FF6B2D&\\fscx130\\fscy130}${ww.text}{\\c&H00FFFFFF&\\fscx100\\fscy100}`
              }
              return `{\\alpha&H00&\\c&H00FFFFFF&\\fscx100\\fscy100}${ww.text}{\\c&H00FFFFFF&\\fscx100\\fscy100}`
            })
            .join(' ')
          lines.push(`Dialogue: 0,${secToAssTime(ws)},${secToAssTime(we)},Default,,0,0,0,,${activeText}`)

          cursor = Math.max(cursor, we)
        }

        if (ge > cursor) {
          lines.push(`Dialogue: 0,${secToAssTime(cursor)},${secToAssTime(ge)},Default,,0,0,0,,{\\alpha&H00&\\c&H00FFFFFF&\\fscx100\\fscy100}${groupText}`)
        }
      }

      continue
    }

    // Fallback: heuristic timing when we only have segment-level timestamps.
    const s0 = Math.max(0, segAbsStart - clipStartSec)
    const e0 = Math.max(s0 + 0.12, Math.min(clipDur, segAbsEnd - clipStartSec))
    if (!Number.isFinite(s0) || !Number.isFinite(e0)) continue
    if (e0 <= 0) continue
    if (s0 >= clipDur) continue

    const rawText = escapeAssText(seg.text)
    const words = rawText.split(/\s+/g).map((w) => w.trim()).filter(Boolean)
    if (!words.length) continue

    const chunks: string[][] = []
    for (let i = 0; i < words.length; i += 4) {
      chunks.push(words.slice(i, i + 4))
    }

    const totalDur = Math.max(0.12, e0 - s0)
    const chunkWeights = chunks.map((cw) => cw.reduce((acc, w) => acc + wordWeight(w), 0))
    const totalW = chunkWeights.reduce((a, b) => a + b, 0) || 1

    let cursor = s0
    for (let i = 0; i < chunks.length; i++) {
      const frac = chunkWeights[i] / totalW
      const cd = i === chunks.length - 1 ? Math.max(0.12, e0 - cursor) : Math.max(0.12, totalDur * frac)
      const cs = cursor
      const ce = Math.min(e0, cs + cd)
      cursor = ce
      if (ce <= cs) continue

      const chunkWords = chunks[i]
      const chunkDur = Math.max(0.12, ce - cs)
      const wordWs = chunkWords.map((w) => wordWeight(w))
      const sumWordW = wordWs.reduce((a, b) => a + b, 0) || 1

      let t = cs
      for (let wi = 0; wi < chunkWords.length; wi++) {
        const ideal = (chunkDur * wordWs[wi]) / sumWordW
        const minD = 0.10
        const maxD = 0.55
        const wd = wi === chunkWords.length - 1 ? Math.max(minD, ce - t) : clamp(ideal, minD, maxD)
        const ws = t
        const we = Math.min(ce, ws + wd)
        t = we
        if (we <= ws) continue

        const activeText = chunkWords
          .map((w, j) => {
            if (j === wi) {
              return `{\\alpha&H00&\\c&H00FF6B2D&\\fscx130\\fscy130}${w}{\\c&H00FFFFFF&\\fscx100\\fscy100}`
            }
            return `{\\alpha&H00&\\c&H00FFFFFF&\\fscx100\\fscy100}${w}{\\c&H00FFFFFF&\\fscx100\\fscy100}`
          })
          .join(' ')
        lines.push(`Dialogue: 0,${secToAssTime(ws)},${secToAssTime(we)},Default,,0,0,0,,${activeText}`)
      }

      const all = chunkWords.join(' ').trim()
      if (all && ce > t) {
        lines.push(`Dialogue: 0,${secToAssTime(t)},${secToAssTime(ce)},Default,,0,0,0,,{\\alpha&H00&\\c&H00FFFFFF&\\fscx100\\fscy100}${all}`)
      }
    }
  }

  return lines.join('\n')
}

function toFfmpegPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:')
}

function pickPreviewClip(structuredClips: StructuredClipLike[]): StructuredClipLike | null {
  if (!Array.isArray(structuredClips) || structuredClips.length === 0) return null
  const sorted = [...structuredClips].sort((a, b) => {
    const as = typeof a.preliminaryScore === 'number' ? a.preliminaryScore : 0
    const bs = typeof b.preliminaryScore === 'number' ? b.preliminaryScore : 0
    return bs - as
  })
  return sorted[0] ?? null
}

function pickTopClips(structuredClips: StructuredClipLike[], limit: number): StructuredClipLike[] {
  if (!Array.isArray(structuredClips) || structuredClips.length === 0) return []
  const sorted = [...structuredClips].sort((a, b) => {
    const as = typeof a.preliminaryScore === 'number' ? a.preliminaryScore : 0
    const bs = typeof b.preliminaryScore === 'number' ? b.preliminaryScore : 0
    return bs - as
  })
  return sorted.slice(0, Math.max(0, limit))
}

function dedupeAndSpreadClips(clips: StructuredClipLike[], opts: { maxClips: number; minGapSec: number }): StructuredClipLike[] {
  const maxClips = Math.max(1, Math.floor(opts.maxClips))
  const minGapSec = Number.isFinite(opts.minGapSec) ? Math.max(0, opts.minGapSec) : 0

  const sorted = [...clips]
    .filter((c) => typeof c?.startSec === 'number' && typeof c?.endSec === 'number' && c.endSec > c.startSec)
    .sort((a, b) => {
      const as = typeof a.preliminaryScore === 'number' ? a.preliminaryScore : 0
      const bs = typeof b.preliminaryScore === 'number' ? b.preliminaryScore : 0
      if (bs !== as) return bs - as
      return a.startSec - b.startSec
    })

  const seen = new Set<string>()
  const picked: StructuredClipLike[] = []

  for (const c of sorted) {
    const key = `${Math.round(c.startSec * 10) / 10}-${Math.round(c.endSec * 10) / 10}`
    if (seen.has(key)) continue
    const overlaps = picked.some((p) => {
      const gap = Math.min(Math.abs(p.startSec - c.startSec), Math.abs(p.endSec - c.endSec))
      const intersects = !(c.endSec <= p.startSec || c.startSec >= p.endSec)
      return intersects || gap < minGapSec
    })
    if (overlaps) continue
    seen.add(key)
    picked.push(c)
    if (picked.length >= maxClips) break
  }

  return picked
}

function getPadSeconds(key: string, fallback: number): number {
  const n = Number(process.env[key])
  return Number.isFinite(n) && n >= 0 ? Math.min(2, n) : fallback
}

async function runFfmpeg(args: string[], opts?: { cwd?: string }): Promise<void> {
  const ffmpegPath = path.join(process.cwd(), 'ffmpeg.exe')
  await withLimiter('ffmpeg', async () => {
    await new Promise<void>((resolve, reject) => {
      const p = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'], cwd: opts?.cwd })
      let stderr = ''
      p.stderr.on('data', (d) => {
        stderr += d.toString()
      })
      p.on('error', (e) => reject(e))
      p.on('close', (code) => {
        if (code === 0) resolve()
        else reject(new Error(`ffmpeg exited with code ${code}: ${stderr.slice(0, 4000)}`))
      })
    })
  })
}

export async function POST(request: Request) {
  let projectIdForError: string | null = null

  try {
    const { projectId } = await request.json()
    projectIdForError = typeof projectId === 'string' ? projectId : null
    if (!projectIdForError) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 })
    }

    const projectRef = doc(db, 'editorProjects', projectIdForError)
    const snap = await getDoc(projectRef)
    if (!snap.exists()) return NextResponse.json({ error: 'Project not found' }, { status: 404 })

    const existing = snap.data() as ProjectData
    if (Array.isArray(existing?.renderedClips) && existing.renderedClips.length > 0) {
      return NextResponse.json({ success: true, renderedClips: existing.renderedClips })
    }

    const videoUrl = typeof existing.videoUrl === 'string' ? existing.videoUrl : null
    const structured = Array.isArray(existing.structuredClips) ? (existing.structuredClips as StructuredClipLike[]) : null
    if (!videoUrl || !structured || structured.length === 0) {
      return NextResponse.json({ error: 'Missing videoUrl or structuredClips' }, { status: 400 })
    }

    const transcriptRaw = (existing as ProjectData & Record<string, unknown>).transcript
    const transcriptSegments = Array.isArray(transcriptRaw)
      ? (transcriptRaw as Array<Record<string, unknown>>)
          .map((s) => ({
            startSec: typeof s.startSec === 'number' ? (s.startSec as number) : NaN,
            endSec: typeof s.endSec === 'number' ? (s.endSec as number) : NaN,
            text: typeof s.text === 'string' ? (s.text as string) : '',
            words: Array.isArray(s.words)
              ? (s.words as Array<Record<string, unknown>>)
                  .map((w) => ({
                    startSec: typeof w.startSec === 'number' ? (w.startSec as number) : NaN,
                    endSec: typeof w.endSec === 'number' ? (w.endSec as number) : NaN,
                    text: typeof w.text === 'string' ? (w.text as string) : '',
                  }))
                  .filter((w) => Number.isFinite(w.startSec) && Number.isFinite(w.endSec) && w.endSec > w.startSec && w.text)
              : undefined,
          }))
          .filter((s) => Number.isFinite(s.startSec) && Number.isFinite(s.endSec) && s.endSec > s.startSec && s.text)
      : []

    const lockKey = 'generate_preview_clip'
    const runId = crypto.randomUUID()
    const nowMs = Date.now()
    const lockTtlMs = 3 * 60 * 1000
    const maxAttempts = 2

    const lockResult = await runTransaction(db, async (tx) => {
      const s = await tx.get(projectRef)
      if (!s.exists()) throw new Error('Project not found')
      const data = s.data() as ProjectData

      if (Array.isArray(data?.renderedClips) && data.renderedClips.length > 0) {
        return { ok: false, alreadyDone: true, renderedClips: data.renderedClips } as const
      }

      const attempts =
        (typeof data?.stepAttempts === 'object' && data?.stepAttempts !== null
          ? ((data.stepAttempts as Record<string, unknown>)[lockKey] as number | undefined)
          : undefined) ?? 0

      if (attempts >= maxAttempts) {
        return { ok: false, blocked: true, attempts } as const
      }

      if (data?.status === 'generating_preview_clip') {
        const lock =
          data?.pipelineLock && typeof data.pipelineLock === 'object'
            ? (data.pipelineLock as Record<string, unknown>)
            : null
        const activeLockKey = lock?.key
        const lockUntilMs = lock?.untilMs
        if (activeLockKey === lockKey && typeof lockUntilMs === 'number' && lockUntilMs > nowMs) {
          return { ok: false, busy: true, runId: lock?.runId ?? null } as const
        }
      }

      tx.update(projectRef, {
        status: 'generating_preview_clip',
        pipelineLock: { key: lockKey, runId, untilMs: nowMs + lockTtlMs },
        stepAttempts: { ...(data?.stepAttempts ?? {}), [lockKey]: attempts + 1 },
        lastStep: 'generate-preview-clip',
        updatedAt: serverTimestamp(),
      })

      return { ok: true } as const
    })

    if ('alreadyDone' in lockResult && lockResult.alreadyDone) {
      return NextResponse.json({ success: true, renderedClips: lockResult.renderedClips })
    }
    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, status: 'generating_preview_clip', runId: lockResult.runId })
    }
    if ('blocked' in lockResult && lockResult.blocked) {
      await updateDoc(projectRef, {
        status: 'preview_clip_failed',
        pipelineLock: null,
        updatedAt: serverTimestamp(),
        lastStep: 'generate-preview-clip',
        lastError: `generate-preview-clip exceeded max attempts (${lockResult.attempts})`,
      })
      return NextResponse.json({ error: 'generate-preview-clip exceeded max attempts' }, { status: 429 })
    }

    const padStart = getPadSeconds('FAST_CUT_PAD_START_SECONDS', 0.15)
    const padEnd = getPadSeconds('FAST_CUT_PAD_END_SECONDS', 0.35)

    const { videoPath: sourceVideoPath } = await getCachedVideoPath({ projectId: projectIdForError, videoUrl })

    const workDir = path.join(process.cwd(), '.cache', 'clipnarrate', 'projects', projectIdForError, 'clips')
    await fs.promises.mkdir(workDir, { recursive: true })

    const filename = `preview_${runId.slice(0, 8)}.mp4`
    const outPath = path.join(workDir, filename)

    // Legacy preview clip intentionally disabled.
    // Keep variables for minimal diff safety but do not generate preview.
    void filename
    void outPath

    const fastClipCountRaw = Number(process.env.FAST_RENDER_CLIP_COUNT ?? process.env.FAST_TARGET_CLIP_COUNT ?? 10)
    const fastClipCount = Number.isFinite(fastClipCountRaw) ? clamp(fastClipCountRaw, 1, 10) : 10
    const minGap = (() => {
      const n = Number(process.env.FAST_MIN_GAP_SECONDS ?? 6)
      return Number.isFinite(n) ? clamp(n, 0, 60) : 6
    })()
    const clipsToRender = dedupeAndSpreadClips(pickTopClips(structured, Math.max(20, fastClipCount * 4)), { maxClips: fastClipCount, minGapSec: minGap })
    const renderedClips: Array<{ startSec: number; endSec: number; durationSec: number; file: string; videoUrl: string; publicId: string; coverFile?: string; coverUrl?: string; finalScore?: number; reason?: string }> = []

    for (let i = 0; i < clipsToRender.length; i++) {
      const c = clipsToRender[i]
      const rawCStart = Math.max(0, c.startSec)
      const rawCEnd = Math.max(rawCStart, c.endSec)
      const cStart = Math.max(0, rawCStart - padStart)
      const cEnd = Math.max(cStart, rawCEnd + padEnd)
      const cDur = Math.max(0.1, cEnd - cStart)
      const maxClipSeconds = Number(process.env.FAST_RENDER_MAX_SECONDS ?? 45)
      const cap = Number.isFinite(maxClipSeconds) ? clamp(maxClipSeconds, 8, 60) : 45
      const effective = Math.min(cap, cDur)

      const outFile = `fast_${i + 1}_${runId.slice(0, 8)}.mp4`
      const out = path.join(workDir, outFile)

      const hook = typeof (c as StructuredClipLike).hook === 'string' ? ((c as StructuredClipLike).hook as string) : ''
      const snippet = typeof (c as StructuredClipLike).transcriptSnippet === 'string' ? ((c as StructuredClipLike).transcriptSnippet as string) : ''
      const keywords = Array.isArray((c as StructuredClipLike).keywords)
        ? ((c as StructuredClipLike).keywords as unknown[]).map((k) => String(k || '')).filter(Boolean)
        : []

      const finalScore = typeof (c as StructuredClipLike).preliminaryScore === 'number'
        ? clamp((c as StructuredClipLike).preliminaryScore as number, 0, 100)
        : undefined
      const reason = (() => {
        const r = (c as StructuredClipLike).reasons
        if (Array.isArray(r)) {
          const joined = (r as unknown[]).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6).join(' · ')
          if (joined) return joined
        }
        return typeof (c as StructuredClipLike).hook === 'string' ? String((c as StructuredClipLike).hook || '').trim() : ''
      })()

      const titleText = escapeDrawtext(hook.trim())
      const titleEnabled = Boolean(titleText)

      const clipEnd = cStart + effective
      const segs = transcriptSegments.filter((s) => s.endSec >= cStart && s.startSec <= clipEnd)
      const ass = buildAssSubtitles({
        segments: segs.map((s) => ({ startSec: s.startSec, endSec: s.endSec, text: s.text, words: (s as { words?: Array<{ startSec: number; endSec: number; text: string }> }).words })),
        clipStartSec: cStart,
        clipEndSec: clipEnd,
        keywords,
      })

      const assFile = path.join(workDir, `fast_${i + 1}_${runId.slice(0, 8)}.ass`)
      await fs.promises.writeFile(assFile, ass, 'utf-8')

      // On Windows, ffmpeg's filter parser can misinterpret subtitle paths.
      // Run ffmpeg with cwd=workDir and reference the ASS file by basename.
      const assBase = path.basename(assFile)

      const vfParts: string[] = []
      // OpusClip-like vertical framing:
      // - Keep the whole 16:9 frame (no crop)
      // - Fit it into 9:16 and center it
      // - Fill the remaining area with a blurred background
      const baseVf =
        "split=2[bg][fg];" +
        "[bg]scale=1080:1920:force_original_aspect_ratio=increase,boxblur=20:1,crop=1080:1920[bg];" +
        "[fg]scale=1080:1920:force_original_aspect_ratio=decrease:flags=lanczos[fg];" +
        "[bg][fg]overlay=(W-w)/2:(H-h)/2"
      vfParts.push(baseVf)
      vfParts.push(`subtitles='${assBase}'`)

      if (titleEnabled) {
        vfParts.push("drawbox=x=0:y=0:w=iw:h=140:color=#2d6bff@0.95:t=fill")
        vfParts.push(
          "drawtext=fontcolor=white:fontsize=56:font='Arial':text='" +
            titleText +
            "':x=(w-text_w)/2:y=40:box=0:shadowcolor=black@0.65:shadowx=2:shadowy=2"
        )
      }

      // If snippet is present but transcript is missing/empty, fallback to a static bottom caption.
      if (!segs.length && snippet.trim()) {
        const captionText = escapeDrawtext(snippet.trim())
        vfParts.push("drawbox=x=0:y=h-240:w=iw:h=240:color=black@0.55:t=fill")
        vfParts.push(
          "drawtext=fontcolor=white:fontsize=46:font='Arial':text='" +
            captionText +
            "':x=(w-text_w)/2:y=h-180:box=0:shadowcolor=black@0.7:shadowx=2:shadowy=2"
        )
      }

      const vf = vfParts.join(',')

      await runFfmpeg([
        '-y',
        '-ss',
        String(cStart),
        '-t',
        String(effective),
        '-i',
        sourceVideoPath,
        '-vf',
        vf,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '26',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-af',
        'loudnorm=I=-16:TP=-1.5:LRA=11',
        '-movflags',
        '+faststart',
        out,
      ], { cwd: workDir })

      const coverFile = `fast_${i + 1}_${runId.slice(0, 8)}.png`
      const coverPath = path.join(workDir, coverFile)
      const coverTs = cStart + Math.min(1.2, Math.max(0.2, effective * 0.25))
      const coverVf = vfParts.filter((x) => !x.startsWith('subtitles=')).join(',')
      await runFfmpeg([
        '-y',
        '-ss',
        String(coverTs),
        '-i',
        sourceVideoPath,
        '-frames:v',
        '1',
        '-c:v',
        'png',
        '-pix_fmt',
        'rgb24',
        '-vf',
        coverVf,
        coverPath,
      ], { cwd: workDir })

      const st2 = await fs.promises.stat(out)
      if (!st2.isFile() || st2.size <= 0) {
        throw new Error(`Rendered clip missing/empty: ${out}`)
      }

      renderedClips.push({
        startSec: cStart,
        endSec: cStart + effective,
        durationSec: effective,
        file: outFile,
        videoUrl: `/api/clip-file?projectId=${encodeURIComponent(projectIdForError)}&file=${encodeURIComponent(outFile)}`,
        publicId: `local:${outFile}`,
        coverFile,
        coverUrl: `/api/clip-file?projectId=${encodeURIComponent(projectIdForError)}&file=${encodeURIComponent(coverFile)}`,
        ...(typeof finalScore === 'number' ? { finalScore } : {}),
        ...(reason ? { reason } : {}),
      })
    }

    await updateDoc(projectRef, {
      renderedClips,
      status: 'preview_clip_ready',
      updatedAt: serverTimestamp(),
      pipelineLock: null,
      lastStep: 'generate-preview-clip',
      lastError: null,
    })

    return NextResponse.json({ success: true, renderedClips })
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError)
        await updateDoc(projectRef, {
          status: 'preview_clip_failed',
          pipelineLock: null,
          updatedAt: serverTimestamp(),
          lastStep: 'generate-preview-clip',
          lastError: errorMessage,
        })
      }
    } catch {
      // ignore
    }
    return NextResponse.json({ error: `Failed to generate preview clip: ${errorMessage}` }, { status: 500 })
  }
}
