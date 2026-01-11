import { NextResponse } from 'next/server'
import { doc, getDoc, updateDoc, serverTimestamp, runTransaction } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { generateCropTrack, checkSamServiceHealth, cropTrackToStaticCrop } from '@/lib/sam3Client'
import { getCachedVideoPath } from '@/lib/videoCache'
import crypto from 'crypto'

export const maxDuration = 300

type ProjectData = {
  structuredClips?: unknown
  videoUrl?: unknown
  status?: unknown
  sam3CropData?: unknown
  stepAttempts?: unknown
  pipelineLock?: unknown
}

export async function POST(request: Request) {
  let projectIdForError: string | null = null
  try {
    const { projectId } = await request.json()
    projectIdForError = typeof projectId === 'string' ? projectId : null

    if (!projectId) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 })
    }

    console.log('[sam3-reframe] Processing project:', projectId)

    // Check if SAM service is available
    const samAvailable = await checkSamServiceHealth()
    if (!samAvailable) {
      console.warn('[sam3-reframe] SAM service not available, skipping reframing')
      return NextResponse.json({
        success: true,
        message: 'SAM service unavailable, skipping reframing',
        skipped: true,
      })
    }

    const projectRef = doc(db, 'editorProjects', projectId)
    const projectSnap = await getDoc(projectRef)

    if (!projectSnap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    const project = projectSnap.data() as ProjectData

    // Check if already processed
    if (project.sam3CropData) {
      console.log('[sam3-reframe] SAM 3 crop data already exists')
      return NextResponse.json({ success: true, sam3CropData: project.sam3CropData })
    }

    // Acquire lock
    const lockKey = 'sam3_reframe'
    const runId = crypto.randomUUID()
    const nowMs = Date.now()
    const lockTtlMs = 10 * 60 * 1000 // 10 minutes
    const maxAttempts = 3

    const lockResult = await runTransaction(db, async (tx) => {
      const snap = await tx.get(projectRef)
      if (!snap.exists()) throw new Error('Project not found')

      const data = snap.data() as ProjectData
      const attempts =
        (typeof data?.stepAttempts === 'object' && data?.stepAttempts !== null
          ? ((data.stepAttempts as Record<string, unknown>)[lockKey] as number | undefined)
          : undefined) ?? 0

      if (attempts >= maxAttempts) {
        return { ok: false, blocked: true, attempts } as const
      }

      if (data?.sam3CropData) {
        return { ok: false, alreadyDone: true, sam3CropData: data.sam3CropData } as const
      }

      const lock =
        data?.pipelineLock && typeof data.pipelineLock === 'object'
          ? (data.pipelineLock as Record<string, unknown>)
          : null
      const activeLockKey = lock?.key
      const lockUntilMs = lock?.untilMs

      if (activeLockKey === lockKey && typeof lockUntilMs === 'number' && lockUntilMs > nowMs) {
        return { ok: false, busy: true, runId: lock?.runId ?? null } as const
      }

      tx.update(projectRef, {
        status: 'sam3_reframing',
        pipelineLock: { key: lockKey, runId, untilMs: nowMs + lockTtlMs },
        stepAttempts: { ...(data?.stepAttempts ?? {}), [lockKey]: attempts + 1 },
        lastStep: 'sam3-reframe',
        updatedAt: serverTimestamp(),
      })

      return { ok: true } as const
    })

    if ('alreadyDone' in lockResult && lockResult.alreadyDone) {
      return NextResponse.json({ success: true, sam3CropData: lockResult.sam3CropData })
    }

    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, status: 'sam3_reframing', runId: lockResult.runId })
    }

    if ('blocked' in lockResult && lockResult.blocked) {
      await updateDoc(projectRef, {
        status: 'sam3_reframe_failed',
        pipelineLock: null,
        lastError: `sam3-reframe exceeded max attempts (${lockResult.attempts})`,
        updatedAt: serverTimestamp(),
      })
      return NextResponse.json({ error: 'sam3-reframe exceeded max attempts' }, { status: 429 })
    }

    // Get video path and clips
    const videoUrl = typeof project.videoUrl === 'string' ? project.videoUrl : null
    const structuredClips = Array.isArray(project.structuredClips) ? project.structuredClips : []

    if (!videoUrl) {
      await updateDoc(projectRef, { pipelineLock: null, updatedAt: serverTimestamp() })
      return NextResponse.json({ error: 'No videoUrl found' }, { status: 400 })
    }

    if (structuredClips.length === 0) {
      await updateDoc(projectRef, { pipelineLock: null, updatedAt: serverTimestamp() })
      return NextResponse.json({ error: 'No clips to reframe' }, { status: 400 })
    }

    console.log(`[sam3-reframe] Processing ${structuredClips.length} clips`)

    // Get cached video path
    const cachedVideo = await getCachedVideoPath({
      projectId,
      videoUrl,
      fastMode: false,
    })

    console.log(`[sam3-reframe] Video path: ${cachedVideo.videoPath}`)

    // Process each clip
    const clipCropData: Array<{
      clipIndex: number
      startSec: number
      endSec: number
      cropTrack: unknown
      staticCrop: { x: number; y: number; width: number; height: number }
      videoWidth: number
      videoHeight: number
    }> = []

    for (let i = 0; i < structuredClips.length; i++) {
      const clip = structuredClips[i] as Record<string, unknown>
      const startSec = typeof clip.startSec === 'number' ? clip.startSec : 0
      const endSec = typeof clip.endSec === 'number' ? clip.endSec : startSec + 30

      console.log(`[sam3-reframe] Processing clip ${i + 1}/${structuredClips.length}: ${startSec}s - ${endSec}s`)

      try {
        const reframeResult = await generateCropTrack(cachedVideo.videoPath, startSec, endSec, {
          targetAspect: '9:16',
          sampleFps: 2.0,
          smoothWindow: 5,
        })

        const staticCrop = cropTrackToStaticCrop(reframeResult.crop_track)

        clipCropData.push({
          clipIndex: i,
          startSec,
          endSec,
          cropTrack: reframeResult.crop_track,
          staticCrop,
          videoWidth: reframeResult.video_width,
          videoHeight: reframeResult.video_height,
        })

        console.log(
          `[sam3-reframe] Clip ${i + 1} processed: ${reframeResult.crop_track.length} keyframes, static crop: ${staticCrop.width}x${staticCrop.height}`
        )
      } catch (error) {
        console.error(`[sam3-reframe] Error processing clip ${i + 1}:`, error)
        // Continue with other clips even if one fails
      }
    }

    // Store crop data in Firestore
    await updateDoc(projectRef, {
      sam3CropData: clipCropData,
      status: 'sam3_reframed',
      pipelineLock: null,
      lastStep: 'sam3-reframe',
      lastError: null,
      updatedAt: serverTimestamp(),
    })

    console.log(`[sam3-reframe] Successfully processed ${clipCropData.length} clips`)

    return NextResponse.json({
      success: true,
      sam3CropData: clipCropData,
      message: `Processed ${clipCropData.length} clips`,
    })
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    console.error('[sam3-reframe] Error:', errorMessage)

    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError)
        await updateDoc(projectRef, {
          status: 'sam3_reframe_failed',
          pipelineLock: null,
          lastError: errorMessage,
          updatedAt: serverTimestamp(),
        })
      }
    } catch {
      // ignore
    }

    return NextResponse.json({ error: `Failed to reframe: ${errorMessage}` }, { status: 500 })
  }
}
