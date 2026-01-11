function computeNextPollMs(status?: unknown, nextStep?: NextStep): number {
  const s = typeof status === 'string' ? status : ''
  const step = nextStep || 'blocked'
  // Long-running steps get longer backoff to reduce churn.
  if (s === 'preprocessing_video' || step === 'preprocess-video') return 5000
  if (s === 'transcribing' || step === 'transcribe') return 5000
  if (s === 'analyzing_audio') return 4000
  if (s === 'nova_motion_detection' || step === 'nova-motion-detection') return 3000
  if (s === 'nova_emotion_detection' || step === 'nova-emotion-detection') return 3000
  if (s === 'detecting_early_hooks' || step === 'detect-early-hooks') return 2500
  if (s === 'clips_detected' || step === 'generate-clips') return 3000
  if (s === 'generating_clips') return 4000
  if (s === 'rendering_clips') return 8000
  if (s === 'clips_rendered' || step === 'done') return 15000
  // Default backoff
  return 1500
}

import { NextResponse } from 'next/server';
import { doc, getDoc, updateDoc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import crypto from 'crypto';

function isPipelineDebugEnabled(): boolean {
  return process.env.PIPELINE_DEBUG === '1'
}

type NextStep =
  | 'preprocess-video'
  | 'transcribe'
  | 'transcribe-partial'
  | 'classify-content'
  | 'detect-early-hooks'
  | 'nova-motion-detection'
  | 'nova-emotion-detection'
  | 'nova-video-insights'
  | 'detect-clips'
  | 'sam3-reframe'
  | 'extract-clip-metadata'
  | 'generate-preview-clip'
  | 'generate-clips'
  | 'done'
  | 'blocked';

type ProjectData = Record<string, unknown>;

type PipelineMode = 'fast' | 'heavy'

function shouldRunFastOnly(mode: PipelineMode): boolean {
  return mode === 'fast'
}


function getFastTranscriptSeconds(): number {
  const n = Number(process.env.FAST_TRANSCRIPT_SECONDS ?? 90)
  return Number.isFinite(n) && n > 0 ? n : 90
}

function shouldGenerateFastPreview(): boolean {
  return process.env.FAST_ENABLE_PREVIEW !== '0'
}

function computeNextStep(project: ProjectData, mode: PipelineMode): NextStep {
  if (project.status === 'rejected_weak_content') return 'done';

  if (mode === 'fast') {
    const hasPreviewClip = Object.prototype.hasOwnProperty.call(project, 'previewClip')
    const statusStr = typeof (project as Record<string, unknown>)?.status === 'string' ? ((project as Record<string, unknown>).status as string) : ''
    if (hasPreviewClip || statusStr === 'preview_clip_ready') {
      return 'done'
    }
  }
  
  // Terminal condition: once we have rendered clips, never re-trigger generate-clips.
  // We check both status and the presence of clips[] to be robust to partial updates.
  if (Array.isArray((project as Record<string, unknown>).clips) && ((project as Record<string, unknown>).clips as unknown[]).length > 0) {
    return 'done'
  }

  // If a long-running step is already in progress, do not re-trigger it.
  // generate-clips has its own lock, but without this guard the runner will spam it.
  if (
    project.status === 'rendering_clips' ||
    project.status === 'generating_clips' ||
    project.status === 'preprocessing_video' ||
    project.status === 'sam3_reframing' ||
    project.status === 'transcribing' ||
    project.status === 'analyzing_audio'
  ) return 'blocked'
  
  if (!project.videoMetadata) return 'preprocess-video';

  if (mode === 'fast') {
    const needsTranscript = !Object.prototype.hasOwnProperty.call(project, 'transcriptPartial') && !project.transcript
    if (needsTranscript) return 'transcribe-partial'

    const hasAttemptedClipDetection = Object.prototype.hasOwnProperty.call(project, 'candidateClips')
    if (!hasAttemptedClipDetection) return 'detect-clips'

    if (!Array.isArray(project.structuredClips) || project.structuredClips.length === 0) return 'extract-clip-metadata'

    if (shouldGenerateFastPreview()) {
      const hasPreview = Object.prototype.hasOwnProperty.call(project, 'previewClip')
      if (!hasPreview) return 'generate-preview-clip'
      return 'done'
    }

    if (!Array.isArray(project.clips) || project.clips.length === 0) return 'generate-clips'
    return 'done'
  }

  // Heavy-only requirements
  const needsTranscribeFull = (!project.transcript || !project.audioMetadata);
  const enableNovaInsights = process.env.ENABLE_NOVA_VIDEO_INSIGHTS === '1';
  const needsNovaInsights = enableNovaInsights && (
    !project.novaVideoInsights ||
    !(project.novaVideoInsights as Record<string, unknown>)?.clips ||
    !Array.isArray((project.novaVideoInsights as Record<string, unknown>).clips)
  );

  if (needsTranscribeFull && needsNovaInsights) return 'preprocess-video'; // signal to launch both in parallel
  if (needsTranscribeFull) return 'transcribe';
  if (needsNovaInsights) return 'nova-video-insights';
  
  // Content classification (Heavy mode only, after transcript)
  const hasClassification = Object.prototype.hasOwnProperty.call(project, 'contentClassification');
  if (!hasClassification && project.transcript) {
    return 'classify-content';
  }
  const classification = (project as Record<string, unknown>).contentClassification as { skipSteps?: string[] } | undefined;
  const skipSteps = classification?.skipSteps || [];
  const enableEarlyHooks = process.env.ENABLE_EARLY_HOOKS !== '0';
  const shouldSkipEarlyHooks = skipSteps.includes('detect-early-hooks');
  if (enableEarlyHooks && !shouldSkipEarlyHooks) {
    const hasEarlyHooksField = Object.prototype.hasOwnProperty.call(project, 'earlyHooks');
    const earlyHooksDone = project.status === 'early_hooks_detected' || project.status === 'early_hooks_failed';
    if (!earlyHooksDone && !hasEarlyHooksField) return 'detect-early-hooks';
  }
  const enableNovaMotion = process.env.ENABLE_NOVA_MOTION_DETECTION === '1';
  const shouldSkipMotion = skipSteps.includes('nova-motion-detection');
  if (enableNovaMotion && !shouldSkipMotion) {
    const hasMotionField = Object.prototype.hasOwnProperty.call(project, 'novaMotionEvents');
    const motionDone = project.status === 'nova_motion_detected' || project.status === 'nova_motion_failed';
    if (!motionDone && !hasMotionField) return 'nova-motion-detection';
  }
  const enableNovaEmotion = process.env.ENABLE_NOVA_EMOTION_DETECTION === '1';
  const shouldSkipEmotion = skipSteps.includes('nova-emotion-detection');
  if (enableNovaEmotion && !shouldSkipEmotion) {
    const hasEmotionField = Object.prototype.hasOwnProperty.call(project, 'novaEmotionEvents');
    const emotionDone = project.status === 'nova_emotions_detected' || project.status === 'nova_emotions_failed';
    if (!emotionDone && !hasEmotionField) return 'nova-emotion-detection';
  }
  // Detect clips if not yet attempted
  const hasAttemptedClipDetection = Object.prototype.hasOwnProperty.call(project, 'candidateClips');
  if (!hasAttemptedClipDetection) {
    return 'detect-clips'
  }
  // If clip detection returned empty array, move to metadata extraction with empty clips
  // This prevents infinite loop when no clips can be found
  if (!Array.isArray(project.structuredClips) || project.structuredClips.length === 0) return 'extract-clip-metadata';
  
  // SAM 3 reframing (Heavy mode only, after clips detected)
  const enableSam3 = process.env.ENABLE_SAM3_REFRAME === '1';
  if (enableSam3) {
    const hasSam3Data = Object.prototype.hasOwnProperty.call(project, 'sam3CropData');
    const sam3Done = project.status === 'sam3_reframed' || project.status === 'sam3_reframe_failed';
    if (!sam3Done && !hasSam3Data) return 'sam3-reframe';
  }
  
  if (!Array.isArray(project.clips) || project.clips.length === 0) return 'generate-clips';
  return 'done';
}

export async function POST(request: Request) {
  let projectIdForError: string | null = null;
  try {
    const debug = isPipelineDebugEnabled()
    const body = await request.json();
    const { projectId, mode: bodyMode, forceTranscribe } = body as { projectId?: unknown; mode?: unknown; phase?: unknown; forceTranscribe?: unknown };
    const requestedMode: PipelineMode = bodyMode === 'fast' ? 'fast' : 'heavy'
    const force = forceTranscribe === true
    projectIdForError = typeof projectId === 'string' ? projectId : null;

    if (!projectIdForError) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 });
    }

    const projectRef = doc(db, 'editorProjects', projectIdForError);

    const origin = request.headers.get('origin');
    if (!origin) {
      return NextResponse.json({ error: 'Missing Origin header' }, { status: 400 });
    }

    const lockKey = 'pipeline_runner';
    const runId = crypto.randomUUID();
    const nowMs = Date.now();
    const lockTtlMs = 30 * 1000;

    const lockResult = await runTransaction(db, async (tx) => {
      const snap = await tx.get(projectRef);
      if (!snap.exists()) throw new Error('Project not found');

      const data = snap.data() as ProjectData;
      const mode: PipelineMode = requestedMode
      const step = computeNextStep(data, mode);
      if (debug) {
        console.log(`[run-pipeline] decide projectId=${projectIdForError} requestedMode=${requestedMode} mode=${mode} nextStep=${step} status=${data.status ?? ''} lastStep=${(data as Record<string, unknown>)?.lastStep ?? ''}`)
      }
      if (step === 'done') {
        return { ok: false, done: true, mode } as const;
      }
      if (step === 'blocked') {
        return { ok: false, busy: true, runId: (data as Record<string, unknown>)?.pipelineLock && typeof (data as Record<string, unknown>)?.pipelineLock === 'object' ? ((data as Record<string, unknown>).pipelineLock as Record<string, unknown>).runId ?? null : null, mode } as const;
      }

      const lock =
        (data as Record<string, unknown>)?.pipelineRunnerLock && typeof (data as Record<string, unknown>).pipelineRunnerLock === 'object'
          ? ((data as Record<string, unknown>).pipelineRunnerLock as Record<string, unknown>)
          : null;
      const activeLockKey = lock?.key;
      const lockUntilMs = lock?.untilMs;
      const lockRunId = lock?.runId;
      if (debug) console.log(`[run-pipeline] lock projectId=${projectIdForError} activeLockKey=${activeLockKey ?? ''} lockUntilMs=${lockUntilMs ?? ''} runId=${lockRunId ?? ''}`)
      if (activeLockKey === lockKey && typeof lockUntilMs === 'number' && lockUntilMs > nowMs) {
        if (debug) console.log(`[run-pipeline] busy projectId=${projectIdForError} runId=${lockRunId ?? ''}`)
        return { ok: false, busy: true, runId: lock?.runId ?? null, mode } as const;
      }

      tx.update(projectRef, {
        pipelineRunnerLock: { key: lockKey, runId, untilMs: nowMs + lockTtlMs },
        lastStep: 'run-pipeline',
        updatedAt: serverTimestamp(),
      });
      if (debug) console.log(`[run-pipeline] acquired projectId=${projectIdForError} runId=${runId} nextStep=${step}`)

      return { ok: true, mode } as const;
    });

    if ('done' in lockResult && lockResult.done) {
      return NextResponse.json({ success: true, nextStep: 'done' satisfies NextStep, mode: lockResult.mode, nextPollMs: computeNextPollMs('clips_rendered', 'done') });
    }

    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, nextStep: 'blocked' satisfies NextStep, runId: lockResult.runId, mode: lockResult.mode, nextPollMs: computeNextPollMs() });
    }

    const snap = await getDoc(projectRef);
    if (!snap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const project = snap.data();
    const mode: PipelineMode = requestedMode
    // Legacy FAST cleanup: if preview-only state is present, normalize for heavy run
    try {
      const hasPreviewClip = Object.prototype.hasOwnProperty.call(project as Record<string, unknown>, 'previewClip')
      const statusStr = (project as Record<string, unknown>)?.status as string | undefined
      if (hasPreviewClip || statusStr === 'preview_clip_ready') {
        const projectRef = doc(db, 'editorProjects', projectIdForError);
        const clear: Record<string, unknown> = { status: 'pending_creation', lastStep: 'migrated_from_fast', updatedAt: serverTimestamp() }
        if (hasPreviewClip) clear.previewClip = null
        // Do not delete structuredClips; they may be useful hints downstream
        await updateDoc(projectRef, clear)
        // Refresh snapshot after normalization
        const snap2 = await getDoc(projectRef)
        if (snap2.exists()) {
          Object.assign(project as Record<string, unknown>, snap2.data())
        }
      }
    } catch {
      // best-effort; continue
    }
    const nextStep = computeNextStep(project, mode);
    console.log(`[run-pipeline] projectId=${projectIdForError} requestedMode=${requestedMode} mode=${mode} computed nextStep=${nextStep} status=${(project as Record<string, unknown>)?.status} lastStep=${(project as Record<string, unknown>)?.lastStep}`)
    if (nextStep === 'done') {
      const existingStatus = (project as Record<string, unknown>)?.status
      const hasPreviewClip = Object.prototype.hasOwnProperty.call(project as Record<string, unknown>, 'previewClip')
      const shouldKeepPreviewStatus = mode === 'fast' && (existingStatus === 'preview_clip_ready' || hasPreviewClip)
      await updateDoc(projectRef, { 
        pipelineRunnerLock: null, 
        ...(shouldKeepPreviewStatus ? {} : { status: 'done' }),
        updatedAt: serverTimestamp() 
      });
      return NextResponse.json({ success: true, nextStep, mode, nextPollMs: computeNextPollMs((project as Record<string, unknown>)?.status, nextStep) });
    }
    if (nextStep === 'blocked') {
      await updateDoc(projectRef, { pipelineRunnerLock: null, updatedAt: serverTimestamp() });
      return NextResponse.json({ success: true, nextStep, mode, nextPollMs: computeNextPollMs((project as Record<string, unknown>)?.status, nextStep) });
    }

    // After preprocess-video, we may launch transcribe and nova-video-insights in parallel
    const needsTranscribe = !project.transcript || !project.audioMetadata;
    const enableNovaInsights = process.env.ENABLE_NOVA_VIDEO_INSIGHTS === '1';
    const needsNovaInsights = enableNovaInsights && (
      !project.novaVideoInsights ||
      !(project.novaVideoInsights as Record<string, unknown>)?.clips ||
      !Array.isArray((project.novaVideoInsights as Record<string, unknown>).clips)
    );
    if (nextStep === 'preprocess-video' && needsTranscribe && needsNovaInsights) {
      // Launch both in parallel
      console.log(`[run-pipeline] projectId=${projectIdForError} launching transcribe and nova-video-insights in parallel`);
      const [transcribeRes, nviRes] = await Promise.allSettled([
        fetch(`${origin}/api/transcribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId: projectIdForError, ...(force ? { force: true } : {}) }),
        }),
        fetch(`${origin}/api/nova-video-insights`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId: projectIdForError }),
        }),
      ]);
      const transcribeOk = transcribeRes.status === 'fulfilled' && transcribeRes.value.ok;
      const nviOk = nviRes.status === 'fulfilled' && nviRes.value.ok;
      const transcribeText = transcribeRes.status === 'fulfilled' ? await transcribeRes.value.text() : '';
      const nviText = nviRes.status === 'fulfilled' ? await nviRes.value.text() : '';
      console.log(`[run-pipeline] projectId=${projectIdForError} parallel results transcribe=${transcribeOk} nova-video-insights=${nviOk}`);
      await updateDoc(projectRef, {
        pipelineRunnerLock: null,
        updatedAt: serverTimestamp(),
        lastStep: 'run-pipeline:parallel',
        lastError: (transcribeOk && nviOk) ? null : `transcribe: ${!transcribeOk ? transcribeText : 'ok'}; nova-video-insights: ${!nviOk ? nviText : 'ok'}`,
      });
      return new NextResponse(
        JSON.stringify({ success: transcribeOk && nviOk, transcribeOk, nviOk, nextPollMs: computeNextPollMs('video_preprocessed', 'transcribe') }),
        { status: (transcribeOk && nviOk) ? 200 : 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Removed FAST mode branches

    if (nextStep === 'generate-clips') {
      const url = `${origin}/api/${nextStep}`
      console.log(`[run-pipeline] projectId=${projectIdForError} kick off ${url}`)
      setTimeout(() => {
        fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId: projectIdForError }),
        })
          .then(async (r) => {
            const t = await r.text().catch(() => '')
            console.log(`[run-pipeline] projectId=${projectIdForError} generate-clips async status=${r.status} ok=${r.ok} text=${t.slice(0, 200)}`)
          })
          .catch((e) => {
            console.log(`[run-pipeline] projectId=${projectIdForError} generate-clips async error=${e instanceof Error ? e.message : String(e)}`)
          })
      }, 0)

      await updateDoc(projectRef, {
        pipelineRunnerLock: null,
        updatedAt: serverTimestamp(),
        lastStep: `run-pipeline:${nextStep}`,
        lastError: null,
      })
      console.log(`[run-pipeline] projectId=${projectIdForError} cleared lock and set lastStep=run-pipeline:${nextStep}`)
      return NextResponse.json({ success: true, nextStep, mode, kickedOff: true, nextPollMs: computeNextPollMs((project as Record<string, unknown>)?.status, nextStep) })
    }

    // Normal single-step execution
    const url = `${origin}/api/${nextStep === 'transcribe-partial' ? 'transcribe' : nextStep}`;
    console.log(`[run-pipeline] projectId=${projectIdForError} POST ${url}`);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: projectIdForError,
        ...(nextStep === 'transcribe-partial' ? { maxSeconds: getFastTranscriptSeconds() } : {}),
        ...((nextStep === 'transcribe' || nextStep === 'transcribe-partial') && force ? { force: true } : {}),
      }),
    });

    const text = await res.text();
    console.log(`[run-pipeline] projectId=${projectIdForError} response status=${res.status} ok=${res.ok} text=${text.slice(0, 200)}`);

    await updateDoc(projectRef, {
      pipelineRunnerLock: null,
      updatedAt: serverTimestamp(),
      lastStep: `run-pipeline:${nextStep}`,
      lastError: res.ok ? null : text,
    });
    console.log(`[run-pipeline] projectId=${projectIdForError} cleared lock and set lastStep=run-pipeline:${nextStep}`);

    return new NextResponse(text, {
      status: res.status,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError);
        await updateDoc(projectRef, {
          pipelineRunnerLock: null,
          updatedAt: serverTimestamp(),
          lastStep: 'run-pipeline',
          lastError: msg,
        });
      }
    } catch {
      // ignore
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
