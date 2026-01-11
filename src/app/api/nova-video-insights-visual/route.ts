import { NextResponse } from 'next/server'
import { doc, getDoc, updateDoc, serverTimestamp, runTransaction } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import crypto from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { spawn } from 'child_process'

import { getCachedVideoPath } from '@/lib/videoCache'
import { withLimiter } from '@/lib/limiters'

type ProjectData = {
  videoUrl?: unknown
  prompt?: unknown
  videoMetadata?: unknown
  novaVideoInsights?: unknown
  status?: unknown
  pipelineLock?: unknown
  stepAttempts?: unknown
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

async function runFfmpeg(args: string[]): Promise<void> {
  const ffmpegPath = process.env.FFMPEG_PATH && process.env.FFMPEG_PATH.trim().length > 0
    ? process.env.FFMPEG_PATH.trim()
    : 'ffmpeg'
  await withLimiter('ffmpeg', async () => {
    await new Promise<void>((resolve, reject) => {
      const p = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
      let stderr = ''
      p.stderr.on('data', (d) => {
        stderr += d.toString()
      })
      p.on('error', (e) => reject(e))
      p.on('close', (code) => {
        if (code === 0) resolve()
        else {
          const head = stderr.slice(0, 800)
          const tail = stderr.length > 800 ? stderr.slice(-800) : ''
          reject(new Error(`ffmpeg exited with code ${code}: ${head}${tail ? `\n...\n${tail}` : ''}`))
        }
      })
    })
  })
}

async function getVideoDurationSec(filePath: string): Promise<number | null> {
  const ffprobeCmd = process.env.FFPROBE_PATH && process.env.FFPROBE_PATH.trim().length > 0
    ? process.env.FFPROBE_PATH.trim()
    : 'ffprobe'

  return new Promise((resolve) => {
    const p = spawn(ffprobeCmd, [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath,
    ], { stdio: ['ignore', 'pipe', 'pipe'] })

    let stdout = ''
    p.stdout.on('data', (d) => {
      stdout += d.toString()
    })

    p.on('error', (err) => {
      if ((err as NodeJS.ErrnoException | null)?.code === 'ENOENT') {
        console.warn('[nova-video-insights-visual] ffprobe not found; cannot compute duration')
        resolve(null)
        return
      }

      console.warn(`[nova-video-insights-visual] ffprobe failed; cannot compute duration: ${err instanceof Error ? err.message : String(err)}`)
      resolve(null)
    })

    p.on('close', (code) => {
      if (code !== 0) {
        resolve(null)
        return
      }

      const n = Number.parseFloat(stdout.trim())
      resolve(Number.isFinite(n) && n > 0 ? n : null)
    })
  })
}

function extractJsonFromString(text: string) {
  const stripCodeFences = (s: string) => {
    const t = s.trim()
    const fenceStart = t.indexOf('```')
    if (fenceStart === -1) return t
    const fenceEnd = t.lastIndexOf('```')
    if (fenceEnd === -1 || fenceEnd === fenceStart) return t
    const inner = t.slice(fenceStart + 3, fenceEnd)
    const firstNewline = inner.indexOf('\n')
    const maybeLang = firstNewline === -1 ? inner.trim() : inner.slice(0, firstNewline).trim()
    const body = firstNewline === -1 ? '' : inner.slice(firstNewline + 1)
    if (/^[a-zA-Z0-9_-]+$/.test(maybeLang)) return body.trim()
    return inner.trim()
  }

  const findBalanced = (s: string, startIndex: number, open: '{' | '[', close: '}' | ']') => {
    let depth = 0
    let inString = false
    let escaped = false

    for (let i = startIndex; i < s.length; i++) {
      const ch = s[i]
      if (inString) {
        if (escaped) {
          escaped = false
          continue
        }
        if (ch === '\\') {
          escaped = true
          continue
        }
        if (ch === '"') {
          inString = false
        }
        continue
      }

      if (ch === '"') {
        inString = true
        continue
      }

      if (ch === open) depth++
      else if (ch === close) {
        depth--
        if (depth === 0) return i
      }
    }

    return -1
  }

  const normalized = stripCodeFences(text)
  const trimmed = normalized.trim()

  try {
    return JSON.parse(trimmed)
  } catch {
    const firstObj = trimmed.indexOf('{')
    if (firstObj !== -1) {
      const end = findBalanced(trimmed, firstObj, '{', '}')
      if (end !== -1) {
        const candidate = trimmed.slice(firstObj, end + 1)
        try {
          return JSON.parse(candidate)
        } catch {
          // ignore and fall through
        }
      }
    }

    const firstArray = trimmed.indexOf('[')
    if (firstArray !== -1) {
      const end = findBalanced(trimmed, firstArray, '[', ']')
      if (end !== -1) {
        const candidate = trimmed.slice(firstArray, end + 1)
        try {
          return JSON.parse(candidate)
        } catch {
          // ignore and fall through
        }
      }
    }

    throw new Error('Failed to parse JSON from model response')
  }
}

function isPromptTokensLimitExceeded(errorMessage: string): boolean {
  return errorMessage.toLowerCase().includes('prompt tokens limit exceeded')
}

async function novaVisionJson(args: {
  apiKey: string
  apiUrl: string
  model: string
  prompt: string
  images: Array<{ mime: string; base64: string }>
}): Promise<string> {
  const maxTokensRaw = Number(process.env.VISUAL_INSIGHTS_MAX_TOKENS ?? 350)
  const maxTokens = Number.isFinite(maxTokensRaw) ? Math.max(1, Math.min(1500, maxTokensRaw)) : 350

  const imageDetail = (process.env.VISUAL_INSIGHTS_IMAGE_DETAIL ?? 'low').trim() || 'low'

  const res = await fetch(args.apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${args.apiKey}`,
    },
    body: JSON.stringify({
      model: args.model,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: args.prompt },
            ...args.images.map((img) => ({
              type: 'image_url',
              image_url: { url: `data:${img.mime};base64,${img.base64}`, detail: imageDetail },
            })),
          ],
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
      max_tokens: maxTokens,
    }),
  })

  const raw = await res.text().catch(() => '')
  if (!res.ok) {
    throw new Error(`Nova API error ${res.status}: ${raw.slice(0, 800)}`)
  }

  const data = JSON.parse(raw) as { choices?: Array<{ message?: { content?: unknown } }> }
  const content = data.choices?.[0]?.message?.content
  if (!isNonEmptyString(content)) throw new Error('Nova API returned empty content')
  return content
}

export async function POST(request: Request) {
  let projectIdForError: string | null = null
  try {
    const body = (await request.json().catch(() => null)) as { projectId?: unknown } | null
    const projectId = typeof body?.projectId === 'string' ? body.projectId : null
    projectIdForError = projectId

    if (!projectId) return NextResponse.json({ error: 'Project ID is required' }, { status: 400 })

    const apiKey = process.env.NOVA_API_KEY
    if (!isNonEmptyString(apiKey)) {
      return NextResponse.json({ error: 'NOVA_API_KEY is not configured' }, { status: 500 })
    }

    const apiUrl = process.env.NOVA_API_URL
    if (!isNonEmptyString(apiUrl)) {
      return NextResponse.json({ error: 'NOVA_API_URL is not configured' }, { status: 500 })
    }

    const projectRef = doc(db, 'editorProjects', projectId)
    const snap = await getDoc(projectRef)
    if (!snap.exists()) return NextResponse.json({ error: 'Project not found' }, { status: 404 })

    const existing = snap.data() as ProjectData

    const existingInsights = (() => {
      const nvi = existing?.novaVideoInsights
      if (!nvi || typeof nvi !== 'object') return null
      const clips = (nvi as Record<string, unknown>).clips
      return Array.isArray(clips) && clips.length > 0 ? nvi : null
    })()

    if (existingInsights) {
      return NextResponse.json({ success: true, novaVideoInsights: existingInsights })
    }

    const lockKey = 'nova_video_insights_visual'
    const runId = crypto.randomUUID()
    const nowMs = Date.now()
    const lockTtlMs = 8 * 60 * 1000
    const maxAttempts = 2

    const lockResult = await runTransaction(db, async (tx) => {
      const s = await tx.get(projectRef)
      if (!s.exists()) throw new Error('Project not found')
      const data = s.data() as ProjectData

      const attempts =
        (typeof data?.stepAttempts === 'object' && data?.stepAttempts !== null
          ? ((data.stepAttempts as Record<string, unknown>)[lockKey] as number | undefined)
          : undefined) ?? 0

      if (attempts >= maxAttempts) return { ok: false, blocked: true, attempts } as const

      const lock = data?.pipelineLock && typeof data.pipelineLock === 'object' ? (data.pipelineLock as Record<string, unknown>) : null
      const activeLockKey = lock?.key
      const lockUntilMs = lock?.untilMs
      if (activeLockKey === lockKey && typeof lockUntilMs === 'number' && lockUntilMs > nowMs) {
        return { ok: false, busy: true, runId: lock?.runId ?? null } as const
      }

      tx.update(projectRef, {
        status: 'nova_analyzing_video',
        pipelineLock: { key: lockKey, runId, untilMs: nowMs + lockTtlMs },
        stepAttempts: { ...(data?.stepAttempts ?? {}), [lockKey]: attempts + 1 },
        lastStep: 'nova-video-insights-visual',
        updatedAt: serverTimestamp(),
      })

      return { ok: true } as const
    })

    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, status: 'nova_analyzing_video', runId: lockResult.runId ?? null })
    }

    if ('blocked' in lockResult && lockResult.blocked) {
      return NextResponse.json({ error: 'nova-video-insights-visual exceeded max attempts' }, { status: 429 })
    }

    const videoUrl = typeof existing?.videoUrl === 'string' ? existing.videoUrl : null
    if (!videoUrl) return NextResponse.json({ error: 'No videoUrl found' }, { status: 400 })

    const prompt = typeof existing?.prompt === 'string' ? existing.prompt : ''
    const vm = (existing.videoMetadata && typeof existing.videoMetadata === 'object' ? (existing.videoMetadata as Record<string, unknown>) : null) ?? null
    const durationSecRaw = typeof vm?.durationSec === 'number' ? (vm.durationSec as number) : (typeof vm?.duration === 'number' ? (vm.duration as number) : null)
    const durationSec = typeof durationSecRaw === 'number' && Number.isFinite(durationSecRaw) && durationSecRaw > 0 ? durationSecRaw : null

    const framesRaw = Number(process.env.VISUAL_INSIGHTS_FRAME_COUNT ?? 4)
    const frameCount = Number.isFinite(framesRaw) ? clamp(framesRaw, 2, 8) : 4

    const frameWidthRaw = Number(process.env.VISUAL_INSIGHTS_FRAME_WIDTH ?? 384)
    const frameWidth = Number.isFinite(frameWidthRaw) ? Math.max(160, Math.min(768, frameWidthRaw)) : 384

    // ffmpeg uses -q:v where lower is better quality (larger). Keep quality fairly low to reduce token/prompt cost.
    const jpegQRaw = Number(process.env.VISUAL_INSIGHTS_JPEG_Q ?? 14)
    const jpegQ = Number.isFinite(jpegQRaw) ? Math.max(8, Math.min(24, jpegQRaw)) : 14

    const { videoPath } = await getCachedVideoPath({ projectId, videoUrl })

    const tempDir = os.tmpdir()
    const workDir = await fs.promises.mkdtemp(path.join(tempDir, `clipnarrate_visual_${projectId.slice(0, 8)}_`))

    const probedDurationSec = durationSec ?? (await getVideoDurationSec(videoPath))
    const totalWindow = probedDurationSec ?? Math.max(30, frameCount * 8)
    const safeEnd = Math.max(1, totalWindow)
    const points: number[] = []
    for (let i = 0; i < frameCount; i++) {
      const t = ((i + 1) / (frameCount + 1)) * safeEnd
      const clamped = probedDurationSec ? Math.min(Math.max(0, t), Math.max(0, probedDurationSec - 0.05)) : Math.max(0, t)
      points.push(clamped)
    }

    let images: Array<{ mime: string; base64: string; t: number }> = []

    for (let i = 0; i < points.length; i++) {
      const t = points[i]
      const out = path.join(workDir, `frame_${String(i + 1).padStart(2, '0')}.jpg`)
      await runFfmpeg([
        '-hide_banner',
        '-loglevel', 'error',
        '-y',
        '-ss', String(t),
        '-i', videoPath,
        '-an',
        '-vf', `scale=${frameWidth}:-2`,
        '-frames:v', '1',
        '-q:v', String(jpegQ),
        out,
      ])
      const buf = await fs.promises.readFile(out)
      images.push({ mime: 'image/jpeg', base64: buf.toString('base64'), t })
    }

    const visionModel = process.env.NOVA_VISION_MODEL ?? 'nova-2-lite-v1'

    const buildUserText = (opts: { compact: boolean }) => {
      if (opts.compact) {
        return [
          'Analyze visuals only. Return ONLY valid JSON.',
          `user_instructions: ${prompt || '(none)'}`,
          'json_schema: {summary:string, videoType:string, setting:string, suggestedClips:[{startSec:number,endSec:number,score:number,reason:string}]}'
        ].join('\n')
      }

      return [
        'You are an expert video analyst.',
        'The video has little/no usable audio. Analyze visuals only.',
        '',
        `User instructions (optional): ${prompt || '(none)'}`,
        '',
        `I will provide ${images.length} frames sampled across the timeline.`,
        'Return ONLY valid JSON (no markdown) with this schema:',
        '{',
        '  "summary": string,',
        '  "videoType": string,',
        '  "setting": string,',
        '  "people": { "countEstimate": number, "description": string },',
        '  "objects": string[],',
        '  "actions": string[],',
        '  "style": { "camera": string, "editing": string, "lighting": string },',
        '  "onScreenText": string[],',
        '  "scenes": [ { "startSec": number, "endSec": number, "description": string } ],',
        '  "interestingMoments": [ { "t": number, "reason": string, "score": number } ],',
        '  "suggestedClips": [ { "startSec": number, "endSec": number, "score": number, "reason": string } ]',
        '}',
        '',
        'Important:',
        '- suggestedClips should NOT depend on transcript.',
        '- prefer visual changes: scene changes, gestures, demonstrations, big reveals.',
        '- avoid cutting in the middle of a visible action; end after the action resolves.',
        '- if uncertain, still provide best-effort ranges.',
        '',
        'Frame timestamps (seconds):',
        JSON.stringify(images.map((i) => i.t)),
      ].join('\n')
    }

    const buildTinySingleFrame = async (): Promise<Array<{ mime: string; base64: string; t: number }>> => {
      const tinyWidth = 96
      const tinyQ = 28
      const t = probedDurationSec ? Math.max(0, Math.min(probedDurationSec / 2, Math.max(0, probedDurationSec - 0.05))) : (points[0] ?? 0)
      const out = path.join(workDir, 'frame_tiny_01.jpg')
      await runFfmpeg([
        '-hide_banner',
        '-loglevel', 'error',
        '-y',
        '-ss', String(t),
        '-i', videoPath,
        '-an',
        '-vf', `scale=${tinyWidth}:-2`,
        '-frames:v', '1',
        '-q:v', String(tinyQ),
        out,
      ])
      const buf = await fs.promises.readFile(out)
      return [{ mime: 'image/jpeg', base64: buf.toString('base64'), t }]
    }

    const startedAt = Date.now()
    let raw: string
    try {
      raw = await novaVisionJson({
        apiKey,
        apiUrl,
        model: visionModel,
        prompt: buildUserText({ compact: false }),
        images: images.map((i) => ({ mime: i.mime, base64: i.base64 })),
      })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (!isPromptTokensLimitExceeded(msg)) throw e

      console.warn('[nova-video-insights-visual] Prompt token limit exceeded; retrying with a single tiny frame')
      images = await buildTinySingleFrame()
      raw = await novaVisionJson({
        apiKey,
        apiUrl,
        model: visionModel,
        prompt: buildUserText({ compact: true }),
        images: images.map((i) => ({ mime: i.mime, base64: i.base64 })),
      })
    }
    const latencyMs = Date.now() - startedAt

    const parsed = extractJsonFromString(raw)

    const novaVideoInsights = {
      ...parsed,
      model: visionModel,
      latencyMs,
      createdAt: new Date().toISOString(),
      visualOnly: true,
    }

    // Transform suggestedClips to top-level clips for downstream compatibility
    const suggestedClips = (parsed && typeof parsed === 'object' && 'suggestedClips' in parsed && Array.isArray((parsed as { suggestedClips?: unknown }).suggestedClips))
      ? (parsed as { suggestedClips: unknown[] }).suggestedClips
      : []

    const clips = suggestedClips
      .filter((c): c is { startSec: number; endSec: number; score?: number; reason?: string } => {
        return Boolean(c && typeof c === 'object' && typeof (c as { startSec?: unknown }).startSec === 'number' && typeof (c as { endSec?: unknown }).endSec === 'number')
      })
      .map((c, idx) => ({
        id: `visual_${idx + 1}`,
        startSec: c.startSec,
        endSec: c.endSec,
        score: typeof c.score === 'number' ? c.score : 1,
        reason: typeof c.reason === 'string' ? c.reason : '',
        source: 'nova_visual',
      }))

    await updateDoc(projectRef, {
      novaVideoInsights,
      clips, // top-level clips for extract-clip-metadata and generate-preview-clip
      status: 'nova_video_insights_ready',
      pipelineLock: null,
      updatedAt: serverTimestamp(),
      lastStep: 'nova-video-insights-visual',
      lastError: null,
    })

    return NextResponse.json({ success: true, novaVideoInsights })
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError)
        await updateDoc(projectRef, {
          status: 'nova_video_insights_failed',
          pipelineLock: null,
          updatedAt: serverTimestamp(),
          lastStep: 'nova-video-insights-visual',
          lastError: errorMessage,
        })
      }
    } catch {
      // ignore
    }

    return NextResponse.json({ success: false, error: `Failed to generate visual video insights: ${errorMessage}` }, { status: 200 })
  }
}
