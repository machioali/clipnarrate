import { NextResponse } from 'next/server'
import { addDoc, collection, doc, updateDoc, serverTimestamp, getDoc } from 'firebase/firestore'
import { Agent } from 'undici'

import { db } from '@/lib/firebase'

function getEnvNumber(key: string, fallback: number): number {
  const n = Number(process.env[key])
  return Number.isFinite(n) && n > 0 ? n : fallback
}

function isDebugEnabled(): boolean {
  return process.env.PIPELINE_DEBUG === '1' || process.env.SIMPLE_CLIPS_DEBUG === '1'
}

function isScanEnabled(): boolean {
  return process.env.PIPELINE_SCAN === '1' || process.env.SIMPLE_CLIPS_SCAN === '1'
}

function getUndiciDispatcher(timeoutMs: number): unknown {
  const t = Number(timeoutMs)
  if (!Number.isFinite(t) || t <= 0) return undefined
  // undici timeouts are in milliseconds
  return new Agent({ headersTimeout: t, bodyTimeout: t })
}

export async function POST(request: Request) {
  try {
    const debug = isDebugEnabled()
    const scan = isScanEnabled()
    const origin = request.headers.get('origin')
    if (!origin) {
      return NextResponse.json({ error: 'Missing Origin header' }, { status: 400 })
    }

    const body = (await request.json().catch(() => null)) as {
      prompt?: unknown
      clipIntent?: unknown
      videoUrl?: unknown
      forceTranscribe?: unknown
    } | null

    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : ''
    const clipIntent = typeof body?.clipIntent === 'string' ? body.clipIntent.trim() : ''
    const videoUrl = typeof body?.videoUrl === 'string' ? body.videoUrl.trim() : ''
    const forceTranscribe = body?.forceTranscribe === true

    if (!prompt) return NextResponse.json({ error: 'prompt is required' }, { status: 400 })
    if (!videoUrl) return NextResponse.json({ error: 'videoUrl is required' }, { status: 400 })

    const projectData = {
      prompt,
      ...(clipIntent ? { clipIntent } : {}),
      videoUrl,
      preferredMode: 'simple',
      generateRequested: false,
      status: 'simple_running',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastStep: 'simple-clips',
      lastError: null,
    }

    const projectDoc = await addDoc(collection(db, 'editorProjects'), projectData)
    const projectId = projectDoc.id

    if (debug) {
      console.log(`[simple-clips] start projectId=${projectId}`)
      console.log(`[simple-clips] origin=${origin}`)
    }

    const projectRef = doc(db, 'editorProjects', projectId)

    const callStep = async (path: string, payload: Record<string, unknown>, opts?: { timeoutMs?: number }) => {
      const t0 = Date.now()
      if (debug) {
        const keys = Object.keys(payload).join(',')
        console.log(`[simple-clips] step:start path=${path} keys=${keys}`)
      }
      const timeoutMs = (() => {
        const n = Number(opts?.timeoutMs)
        return Number.isFinite(n) && n > 0 ? n : 240_000
      })()

      const dispatcher = getUndiciDispatcher(timeoutMs)

      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

      let res: Response
      try {
        res = await fetch(`${origin}${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          cache: 'no-store',
          signal: controller.signal,
          ...(dispatcher ? ({ dispatcher } as unknown as Record<string, unknown>) : {}),
        } as RequestInit)
      } catch (e) {
        if (e && typeof e === 'object' && 'name' in e && (e as { name?: unknown }).name === 'AbortError') {
          throw new Error(`${path} timed out after ${timeoutMs}ms`)
        }
        throw e
      } finally {
        clearTimeout(timeoutId)
      }

      const text = await res.text().catch(() => '')

      if (debug) {
        const dt = Date.now() - t0
        console.log(`[simple-clips] step:done path=${path} status=${res.status} ms=${dt} bytes=${text.length}`)
      }
      if (!res.ok) {
        throw new Error(`${path} failed (${res.status}): ${text.slice(0, 4000)}`)
      }

      return text
    }

    const fastSeconds = getEnvNumber('FAST_TRANSCRIPT_SECONDS', 90)
    const transcribeTimeoutMs = (() => {
      const fallback = scan ? 1800_000 : 240_000
      const n = Number(process.env.SIMPLE_CLIPS_TRANSCRIBE_TIMEOUT_MS ?? process.env.TRANSCRIBE_TIMEOUT_MS)
      return Number.isFinite(n) && n > 0 ? n : fallback
    })()

    const preprocessTimeoutMs = (() => {
      const envVideoTimeout = Number(process.env.VIDEO_CACHE_TIMEOUT_MS ?? process.env.YTDLP_TIMEOUT_MS)
      const fallback = Number.isFinite(envVideoTimeout) && envVideoTimeout > 0 ? Math.floor(envVideoTimeout) : 30 * 60_000
      const n = Number(process.env.SIMPLE_CLIPS_PREPROCESS_TIMEOUT_MS)
      return Number.isFinite(n) && n > 0 ? n : fallback
    })()

    const defaultStepTimeoutMs = (() => {
      const n = Number(process.env.SIMPLE_CLIPS_STEP_TIMEOUT_MS)
      return Number.isFinite(n) && n > 0 ? n : 240_000
    })()

    const detectClipsTimeoutMs = (() => {
      const n = Number(process.env.SIMPLE_CLIPS_DETECT_TIMEOUT_MS)
      if (Number.isFinite(n) && n > 0) return n
      // Detect-clips can be slow on long videos; give it more headroom than generic steps.
      return Math.max(defaultStepTimeoutMs, 600_000)
    })()

    const generatePreviewTimeoutMs = (() => {
      const n = Number(process.env.SIMPLE_CLIPS_PREVIEW_TIMEOUT_MS ?? process.env.VIDEO_CACHE_TIMEOUT_MS ?? process.env.YTDLP_TIMEOUT_MS)
      if (Number.isFinite(n) && n > 0) return Math.floor(n)
      // ffmpeg rendering can be quite slow on Windows and long videos; be generous.
      // Default to at least 30 minutes, or the generic step timeout if higher.
      return Math.max(defaultStepTimeoutMs, 30 * 60_000)
    })()

    if (debug) {
      console.log(`[simple-clips] config FAST_TRANSCRIPT_SECONDS=${fastSeconds} FAST_TRANSCRIPT_SECONDS_RETRY=${process.env.FAST_TRANSCRIPT_SECONDS_RETRY ?? ''}`)
      console.log(`[simple-clips] config scan=${scan}`)
    }

    await callStep('/api/preprocess-video', { projectId, mode: 'fast' }, { timeoutMs: preprocessTimeoutMs })
    let transcribeResult = scan
      ? await callStep('/api/transcribe', { projectId, ...(forceTranscribe ? { force: true } : {}) }, { timeoutMs: transcribeTimeoutMs })
      : await callStep('/api/transcribe', { projectId, maxSeconds: fastSeconds, ...(forceTranscribe ? { force: true } : {}) }, { timeoutMs: transcribeTimeoutMs })

    let transcribeJson: unknown = null
    try {
      transcribeJson = transcribeResult ? (JSON.parse(transcribeResult) as unknown) : null
    } catch {
      transcribeJson = null
    }

    // Detect empty/very short transcript and run visual-only Nova 2 Lite analysis
    let transcript = (transcribeJson && typeof transcribeJson === 'object' && 'transcript' in transcribeJson)
      ? (transcribeJson as { transcript?: unknown }).transcript
      : null
    let isTranscriptEmpty = !Array.isArray(transcript) || transcript.length === 0 || (Array.isArray(transcript) && transcript.length === 1 && typeof transcript[0] === 'object' && transcript[0] && typeof (transcript[0] as { text?: unknown }).text === 'string' && !(transcript[0] as { text: string }).text.trim())

    if (debug) {
      const tLen = Array.isArray(transcript) ? transcript.length : 0
      const first = Array.isArray(transcript) && transcript[0] && typeof transcript[0] === 'object' ? (transcript[0] as Record<string, unknown>) : null
      const last = Array.isArray(transcript) && transcript[tLen - 1] && typeof transcript[tLen - 1] === 'object' ? (transcript[tLen - 1] as Record<string, unknown>) : null
      const firstStart = typeof first?.startSec === 'number' ? (first.startSec as number) : null
      const lastEnd = typeof last?.endSec === 'number' ? (last.endSec as number) : null
      console.log(`[simple-clips] transcript initial segments=${tLen} firstStart=${firstStart} lastEnd=${lastEnd} empty=${isTranscriptEmpty}`)
    }

    // In scan mode, don't do partial retry logic (we already requested the full transcript).
    if (!scan && isTranscriptEmpty) {
      const retrySeconds = getEnvNumber('FAST_TRANSCRIPT_SECONDS_RETRY', Math.max(120, fastSeconds * 3))
      if (retrySeconds > fastSeconds) {
        if (debug) console.log(`[simple-clips] transcript retry enabled retrySeconds=${retrySeconds}`)
        try {
          transcribeResult = await callStep('/api/transcribe', { projectId, maxSeconds: retrySeconds, ...(forceTranscribe ? { force: true } : {}) })
          try {
            transcribeJson = transcribeResult ? (JSON.parse(transcribeResult) as unknown) : null
          } catch {
            transcribeJson = null
          }
          transcript = (transcribeJson && typeof transcribeJson === 'object' && 'transcript' in transcribeJson)
            ? (transcribeJson as { transcript?: unknown }).transcript
            : null
          isTranscriptEmpty = !Array.isArray(transcript) || transcript.length === 0 || (Array.isArray(transcript) && transcript.length === 1 && typeof transcript[0] === 'object' && transcript[0] && typeof (transcript[0] as { text?: unknown }).text === 'string' && !(transcript[0] as { text: string }).text.trim())

          if (debug) {
            const tLen = Array.isArray(transcript) ? transcript.length : 0
            const first = Array.isArray(transcript) && transcript[0] && typeof transcript[0] === 'object' ? (transcript[0] as Record<string, unknown>) : null
            const last = Array.isArray(transcript) && transcript[tLen - 1] && typeof transcript[tLen - 1] === 'object' ? (transcript[tLen - 1] as Record<string, unknown>) : null
            const firstStart = typeof first?.startSec === 'number' ? (first.startSec as number) : null
            const lastEnd = typeof last?.endSec === 'number' ? (last.endSec as number) : null
            console.log(`[simple-clips] transcript retry segments=${tLen} firstStart=${firstStart} lastEnd=${lastEnd} empty=${isTranscriptEmpty}`)
          }
        } catch {
          // ignore retry failure; fall through to visual-only path
          if (debug) console.warn(`[simple-clips] transcript retry failed (continuing)`)
        }
      }
    }

    if (isTranscriptEmpty) {
      console.log(`[simple-clips] Transcript empty for ${projectId}, running visual-only Nova 2 Lite analysis`)
      let novaOk = false
      try {
        await callStep('/api/nova-video-insights-visual', { projectId }, { timeoutMs: defaultStepTimeoutMs })
        novaOk = true
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        if (process.env.SIMPLE_CLIPS_DEBUG === '1') {
          console.warn(`[simple-clips] Nova visual insights failed for ${projectId} (continuing): ${msg.slice(0, 300)}`)
        }
        novaOk = false
      }

      // If Nova failed, create a simple fallback clip list so downstream steps can still run.
      if (!novaOk) {
        if (debug) console.log(`[simple-clips] using fallback clip picker (Nova visual insights failed)`)
        const snap = await getDoc(projectRef)
        const data = snap.exists() ? (snap.data() as Record<string, unknown>) : null
        const vm = data && typeof data.videoMetadata === 'object' && data.videoMetadata ? (data.videoMetadata as Record<string, unknown>) : null
        const motionScores = vm && Array.isArray(vm.motionScores) ? (vm.motionScores as unknown[]) : []
        const sceneChanges = vm && Array.isArray(vm.sceneChanges) ? (vm.sceneChanges as unknown[]) : []
        const durationSecRaw = typeof vm?.durationSec === 'number' ? (vm.durationSec as number) : (typeof vm?.duration === 'number' ? (vm.duration as number) : null)
        const durationSec = (() => {
          if (typeof durationSecRaw === 'number' && Number.isFinite(durationSecRaw) && durationSecRaw > 1) return durationSecRaw
          // preprocess-video motionScores is 1 entry per second
          if (motionScores.length > 1) return motionScores.length
          return 30
        })()

        const pickLenRaw = Number(process.env.FAST_RENDER_MAX_SECONDS ?? 15)
        const clipLen = Number.isFinite(pickLenRaw) ? Math.max(8, Math.min(25, pickLenRaw)) : 15
        const maxStart = Math.max(0, durationSec - clipLen)

        const clampStart = (s: number) => Math.max(0, Math.min(maxStart, s))
        const makeClip = (startSec: number, score: number, reason: string) => ({
          startSec,
          endSec: Math.min(durationSec, startSec + clipLen),
          preliminaryScore: score,
          reasons: [reason],
          signals: { motionPeak: false, soundPeak: false, emotion: null, sceneChange: false },
        })

        const picked: Array<{ startSec: number; endSec: number; preliminaryScore: number; reasons: string[]; signals: { motionPeak: boolean; soundPeak: boolean; emotion: string | null; sceneChange: boolean } }> = []

        // 1) Prefer motion peaks (highest scene_score windows) if available
        const scoredSeconds: Array<{ t: number; s: number }> = motionScores
          .map((v, i) => ({
            t: i,
            s: typeof v === 'number' && Number.isFinite(v) ? v : 0,
          }))
          .sort((a, b) => b.s - a.s)

        const minGap = Math.max(6, Math.floor(clipLen * 0.8))
        for (let i = 0; i < scoredSeconds.length && picked.length < 2; i++) {
          const sec = scoredSeconds[i]
          if (!Number.isFinite(sec.s) || sec.s <= 0) break
          const start = clampStart(sec.t - clipLen / 2)
          const overlaps = picked.some((p) => Math.abs(p.startSec - start) < minGap)
          if (overlaps) continue
          picked.push(makeClip(start, 60 - picked.length * 5, `fallback:motion_peak@${sec.t}s`))
        }

        // 2) If still missing, use scene changes as anchors
        const sceneAnchors = sceneChanges
          .map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null))
          .filter((v): v is number => v !== null)
        for (let i = 0; i < sceneAnchors.length && picked.length < 2; i++) {
          const anchor = sceneAnchors[i]
          const start = clampStart(anchor)
          const overlaps = picked.some((p) => Math.abs(p.startSec - start) < minGap)
          if (overlaps) continue
          picked.push(makeClip(start, 55 - picked.length * 5, `fallback:scene_change@${anchor}s`))
        }

        // 3) Last resort: spread across the timeline (not always 0..15)
        while (picked.length < 2) {
          const frac = picked.length === 0 ? 0.25 : 0.6
          const start = clampStart(durationSec * frac)
          picked.push(makeClip(start, 50 - picked.length * 5, 'fallback:spread'))
        }

        if (debug) {
          console.log(`[simple-clips] fallback candidateClips picked=${picked.length}`)
          for (const p of picked) console.log(`[simple-clips] fallback clip start=${p.startSec} end=${p.endSec} score=${p.preliminaryScore} reason=${p.reasons?.[0] ?? ''}`)
        }

        await updateDoc(projectRef, { candidateClips: picked })
      }

      // Skip MiMo detect-clips for visual-only; go straight to metadata extraction
      await callStep('/api/extract-clip-metadata', { projectId }, { timeoutMs: defaultStepTimeoutMs })
    } else {
      const enableNova = String(process.env.ENABLE_NOVA_VIDEO_INSIGHTS ?? '0') === '1'
      if (debug) console.log(`[simple-clips] transcript present, running mimo detect-clips (enableNovaAudio=${enableNova})`)
      if (enableNova) {
        try {
          await callStep('/api/nova-video-insights', { projectId }, { timeoutMs: defaultStepTimeoutMs })
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e)
          console.warn(`[simple-clips] Nova audio insights failed for ${projectId} (continuing): ${msg.slice(0, 300)}`)
        }
      }
      await callStep('/api/detect-clips', { projectId }, { timeoutMs: detectClipsTimeoutMs })
      // Increase timeout for metadata extraction as it can be heavy for long videos
      await callStep('/api/extract-clip-metadata', { projectId }, { timeoutMs: Math.max(defaultStepTimeoutMs, 900_000) })
    }

    const generated = await callStep('/api/generate-preview-clip', { projectId }, { timeoutMs: generatePreviewTimeoutMs })

    let generatedJson: unknown = null
    try {
      generatedJson = generated ? (JSON.parse(generated) as unknown) : null
    } catch {
      generatedJson = null
    }

    await updateDoc(projectRef, {
      status: 'simple_done',
      updatedAt: serverTimestamp(),
      lastStep: 'simple-clips:done',
      lastError: null,
    })

    if (debug) console.log(`[simple-clips] done projectId=${projectId}`)

    return NextResponse.json({ success: true, projectId, result: generatedJson })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (isDebugEnabled()) console.error('[simple-clips] error', e)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
