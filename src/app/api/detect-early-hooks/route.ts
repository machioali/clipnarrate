import { NextResponse } from 'next/server';
import { doc, getDoc, updateDoc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { novaChatCompletion } from '@/lib/novaClient';
import crypto from 'crypto'

type ProjectData = Record<string, unknown>;

export async function POST(request: Request) {
  let projectIdForError: string | null = null;
  try {
    const { projectId } = await request.json();
    projectIdForError = typeof projectId === 'string' ? projectId : null;

    if (!projectId) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 });
    }

    const projectRef = doc(db, 'editorProjects', projectId);
    const lockKey = 'detect-early-hooks';
    const runId = crypto.randomUUID();
    const nowMs = Date.now();
    const lockTtlMs = 5 * 60 * 1000; // 5 minutes

    const lockResult = await runTransaction(db, async (tx) => {
      const snap = await tx.get(projectRef);
      if (!snap.exists()) throw new Error('Project not found');
      const data = snap.data() as ProjectData;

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
        status: 'detecting_early_hooks',
        pipelineLock: { key: lockKey, runId, untilMs: nowMs + lockTtlMs },
        lastStep: 'detect-early-hooks',
        updatedAt: serverTimestamp(),
      });

      return { ok: true } as const;
    });

    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, status: 'detecting_early_hooks', runId: lockResult.runId });
    }

    const snap = await getDoc(projectRef);
    if (!snap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const project = snap.data();
    const videoUrl = project.videoUrl;
    const transcript = Array.isArray(project.transcript)
      ? (project.transcript as unknown[])
      : (Array.isArray(project.transcriptPartial) ? (project.transcriptPartial as unknown[]) : null);

    if (!videoUrl || typeof videoUrl !== 'string') {
      throw new Error('No video URL found');
    }

    // Build prompt: ask Nova to detect scroll-stopping hooks in the first 2–5 seconds
    const hookPrompt = `
You are a short-form content expert. Your goal: identify scroll‑stopping hooks in the first 2–5 seconds of a video.

Context:
- Video URL: ${videoUrl}
- Transcript (first 5 segments if available): ${transcript ? JSON.stringify(transcript.slice(0, 5), null, 2) : 'N/A'}

Instructions:
1. Watch the first 2–5 seconds of the video.
2. Identify moments that could stop a scroller:
   - Questions (“Did you know…?”)
   - Conflict (“This is why people fail…”)
   - Surprise (“I couldn’t believe…”)
   - Curiosity gap (“Wait until you see…”)
   - Laughter/gasps
   - Sudden visual cuts or loud sounds
3. For each hook, output:
   - startSec (number, when hook starts)
   - endSec (number, when hook ends, max 5s from start)
   - type (one of: question, conflict, surprise, curiosity_gap, laughter, visual_cut, sound_spike)
   - strength (0–1, how strong the hook is)
   - note (optional, why it’s a hook)

Return ONLY valid JSON array of hooks. No markdown. If no strong hooks, return an empty array.

Example:
[
  {"startSec": 1.2, "endSec": 3.0, "type": "question", "strength": 0.85, "note": "Speaker asks a provocative question"},
  {"startSec": 3.5, "endSec": 4.8, "type": "visual_cut", "strength": 0.7, "note": "Abrupt scene change with loud sound"}
]
`;

    const response = await novaChatCompletion({
      messages: [{ role: 'user', content: hookPrompt }],
    });

    const hooksRaw = extractJsonFromString(response);
    const hooks = Array.isArray(hooksRaw) ? (hooksRaw as unknown[]) : [];

    // Validate and normalize hooks
    const normalizedHooks = hooks
      .map((h) => {
        if (typeof h !== 'object' || h === null) return null;
        const any = h as Record<string, unknown>;
        const startSec = typeof any.startSec === 'number' ? any.startSec : null;
        const endSec = typeof any.endSec === 'number' ? any.endSec : null;
        const type = typeof any.type === 'string' ? any.type : null;
        const strength = typeof any.strength === 'number' ? any.strength : null;
        const note = typeof any.note === 'string' ? any.note : null;
        if (
          startSec === null ||
          endSec === null ||
          type === null ||
          strength === null ||
          startSec < 0 ||
          endSec <= startSec ||
          endSec > 5
        )
          return null;
        return { startSec, endSec, type, strength, note };
      })
      .filter((h): h is NonNullable<typeof h> => h !== null);

    await updateDoc(projectRef, {
      earlyHooks: normalizedHooks,
      status: 'early_hooks_detected',
      pipelineLock: null,
      updatedAt: serverTimestamp(),
      lastStep: 'detect-early-hooks',
      lastError: null,
    });

    return NextResponse.json({ success: true, earlyHooks: normalizedHooks });
  } catch (error) {
    console.error('Error in detect-early-hooks:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError);
        await updateDoc(projectRef, {
          status: 'early_hooks_failed',
          earlyHooks: [],
          pipelineLock: null,
          updatedAt: serverTimestamp(),
          lastStep: 'detect-early-hooks',
          lastError: errorMessage,
        });
      }
    } catch {
      // ignore
    }
    return NextResponse.json({ error: `Failed to detect early hooks: ${errorMessage}` }, { status: 500 });
  }
}

function extractJsonFromString(text: string): unknown {
  console.log('[detect-early-hooks] Nova response preview:', text.slice(0, 400));
  const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
  if (jsonMatch) {
    console.log('[detect-early-hooks] Found JSON in markdown block');
    return JSON.parse(jsonMatch[1]);
  }
  const trimmed = text.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      console.log('[detect-early-hooks] Trying trimmed JSON parse');
      return JSON.parse(trimmed);
    } catch {
      // continue
    }
  }

  const firstBracket = text.indexOf('[');
  const lastBracket = text.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    try {
      console.log('[detect-early-hooks] Found JSON between first/last bracket');
      return JSON.parse(text.slice(firstBracket, lastBracket + 1));
    } catch {
      // continue
    }
  }
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    console.log('[detect-early-hooks] Found JSON between first/last brace');
    return JSON.parse(text.slice(firstBrace, lastBrace + 1));
  }
  // Fallback: try parsing the whole text as JSON
  try {
    console.log('[detect-early-hooks] Trying full-text JSON parse');
    return JSON.parse(text);
  } catch {
    console.error('[detect-early-hooks] No JSON found in Nova response');
    throw new Error('No JSON found in response');
  }
}
