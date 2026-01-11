import { NextResponse } from 'next/server';
import { doc, getDoc, updateDoc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import crypto from 'crypto';

import { novaChatCompletion } from '@/lib/novaClient'

type ProjectData = {
  videoUrl?: unknown;
  prompt?: unknown;
  transcript?: unknown;
  novaVideoInsights?: unknown;
  status?: unknown;
  pipelineLock?: unknown;
  stepAttempts?: unknown;
};

function extractJsonFromString(text: string) {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // try to salvage the first JSON array or object in the string
    const firstArray = trimmed.indexOf('[');
    const lastArray = trimmed.lastIndexOf(']');
    if (firstArray !== -1 && lastArray !== -1 && lastArray > firstArray) {
      return JSON.parse(trimmed.slice(firstArray, lastArray + 1));
    }
    const firstObj = trimmed.indexOf('{');
    const lastObj = trimmed.lastIndexOf('}');
    if (firstObj !== -1 && lastObj !== -1 && lastObj > firstObj) {
      return JSON.parse(trimmed.slice(firstObj, lastObj + 1));
    }
    throw new Error('Failed to parse JSON from model response');
  }
}

export async function POST(request: Request) {
  let projectIdForError: string | null = null;
  try {
    const { projectId } = await request.json();
    projectIdForError = typeof projectId === 'string' ? projectId : null;

    if (!projectIdForError) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 });
    }

    const projectRef = doc(db, 'editorProjects', projectIdForError);
    const snap = await getDoc(projectRef);
    if (!snap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const existing = snap.data() as ProjectData;
    const existingInsights = (() => {
      const nvi = existing?.novaVideoInsights;
      if (!nvi || typeof nvi !== 'object') return null;
      const clips = (nvi as Record<string, unknown>).clips;
      return Array.isArray(clips) && clips.length > 0 ? nvi : null;
    })();
    if (existingInsights) {
      return NextResponse.json({ success: true, novaVideoInsights: existingInsights });
    }

    const lockKey = 'nova_video_insights';
    const runId = crypto.randomUUID();
    const nowMs = Date.now();
    const lockTtlMs = 5 * 60 * 1000;
    const maxAttempts = 3;

    const lockResult = await runTransaction(db, async (tx) => {
      const s = await tx.get(projectRef);
      if (!s.exists()) throw new Error('Project not found');

      const data = s.data() as ProjectData;
      const attempts =
        (typeof data?.stepAttempts === 'object' && data?.stepAttempts !== null
          ? ((data.stepAttempts as Record<string, unknown>)[lockKey] as number | undefined)
          : undefined) ?? 0;
      if (attempts >= maxAttempts) {
        return { ok: false, blocked: true, attempts } as const;
      }

      const dataInsights = (() => {
        const nvi = data?.novaVideoInsights;
        if (!nvi || typeof nvi !== 'object') return null;
        const clips = (nvi as Record<string, unknown>).clips;
        return Array.isArray(clips) && clips.length > 0 ? nvi : null;
      })();
      if (dataInsights) {
        return { ok: false, alreadyDone: true, novaVideoInsights: dataInsights } as const;
      }

      const lock =
        data?.pipelineLock && typeof data.pipelineLock === 'object'
          ? (data.pipelineLock as Record<string, unknown>)
          : null;
      const activeLockKey = lock?.key;
      const lockUntilMs = lock?.untilMs;
      if (activeLockKey === lockKey && typeof lockUntilMs === 'number' && lockUntilMs > nowMs) {
        return { ok: false, busy: true, runId: lock?.runId ?? null } as const;
      }

      tx.update(projectRef, {
        status: 'nova_analyzing_video',
        pipelineLock: { key: lockKey, runId, untilMs: nowMs + lockTtlMs },
        stepAttempts: { ...(data?.stepAttempts ?? {}), [lockKey]: attempts + 1 },
        lastStep: 'nova-video-insights',
        updatedAt: serverTimestamp(),
      });

      return { ok: true } as const;
    });

    if ('alreadyDone' in lockResult && lockResult.alreadyDone) {
      return NextResponse.json({ success: true, novaVideoInsights: lockResult.novaVideoInsights });
    }

    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, status: 'nova_analyzing_video', runId: lockResult.runId ?? null });
    }

    if ('blocked' in lockResult && lockResult.blocked) {
      await updateDoc(projectRef, {
        status: 'nova_video_insights_failed',
        pipelineLock: null,
        updatedAt: serverTimestamp(),
        lastStep: 'nova-video-insights',
        lastError: `nova-video-insights exceeded max attempts (${lockResult.attempts})`,
      });
      return NextResponse.json({ error: 'nova-video-insights exceeded max attempts' }, { status: 429 });
    }

    const videoUrl = typeof existing?.videoUrl === 'string' ? (existing.videoUrl as string) : undefined;
    if (!videoUrl) {
      await updateDoc(projectRef, { pipelineLock: null, updatedAt: serverTimestamp() });
      return NextResponse.json({ error: 'No videoUrl found' }, { status: 400 });
    }

    const prompt = typeof existing?.prompt === 'string' ? (existing.prompt as string) : '';
    const transcript = Array.isArray(existing?.transcript) ? (existing.transcript as unknown[]) : null;

    const targetMinClipSec = Number(process.env.TARGET_MIN_CLIP_SEC ?? 8);
    const targetMaxClipSec = Number(process.env.TARGET_MAX_CLIP_SEC ?? 18);

    const userText = `
You are an expert short-form video editor.

Your task: analyze the video and produce a compact "interestingness" map and a list of recommended clip ranges.

User style instructions: "${prompt}"

Constraints:
- Prefer clip duration between ${targetMinClipSec}s and ${targetMaxClipSec}s.
- Avoid very short clips unless extremely strong.
- Avoid overly long clips.
- Do not cut mid-sentence.

If transcript hints are provided, use them as guidance only.

Transcript hints (may be null):
${transcript ? JSON.stringify(transcript.slice(0, 80), null, 2) : 'null'}

Return ONLY valid JSON object with this schema:
{
  "clips": [
    { "startSec": number, "endSec": number, "score": number, "reason": string }
  ],
  "beats": [
    { "t": number, "label": string, "strength": number, "emotion": string | null }
  ]
}
`; 

    const startedAt = Date.now();
    const raw = await novaChatCompletion({
      messages: [
        {
          role: 'user',
          content: `${userText}\n\nVideo URL: ${videoUrl}`,
        },
      ],
    })
    const latencyMs = Date.now() - startedAt;

    const parsed = extractJsonFromString(typeof raw === 'string' ? raw : JSON.stringify(raw ?? {}));

    const novaVideoInsights = {
      ...parsed,
      model: 'nova-2-lite-v1',
      latencyMs,
      createdAt: new Date().toISOString(),
    };

    await updateDoc(projectRef, {
      novaVideoInsights,
      status: 'nova_video_insights_ready',
      pipelineLock: null,
      updatedAt: serverTimestamp(),
      lastStep: 'nova-video-insights',
      lastError: null,
    });

    return NextResponse.json({ success: true, novaVideoInsights });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError);
        await updateDoc(projectRef, {
          status: 'nova_video_insights_failed',
          pipelineLock: null,
          updatedAt: serverTimestamp(),
          lastStep: 'nova-video-insights',
          lastError: errorMessage,
        });
      }
    } catch {
      // ignore
    }

    return NextResponse.json({ error: `Failed to generate nova video insights: ${errorMessage}` }, { status: 500 });
  }
}
