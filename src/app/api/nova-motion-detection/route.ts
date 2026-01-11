import { NextResponse } from 'next/server';
import { doc, getDoc, updateDoc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { novaChatCompletion } from '@/lib/novaClient';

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
    const lockKey = 'nova-motion-detection';
    const runId = crypto.randomUUID();
    const nowMs = Date.now();
    const lockTtlMs = 10 * 60 * 1000; // 10 minutes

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
        status: 'nova_motion_detection',
        pipelineLock: { key: lockKey, runId, untilMs: nowMs + lockTtlMs },
        lastStep: 'nova-motion-detection',
        updatedAt: serverTimestamp(),
      });

      return { ok: true } as const;
    });

    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, status: 'nova_motion_detection', runId: lockResult.runId });
    }

    const snap = await getDoc(projectRef);
    if (!snap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const project = snap.data();
    const videoUrl = project.videoUrl;
    const transcript = Array.isArray(project.transcript) ? (project.transcript as unknown[]) : null;

    if (!videoUrl || typeof videoUrl !== 'string') {
      throw new Error('No video URL found');
    }

    // Prompt Nova to identify motion events and emotion-aware motion
    const motionPrompt = `
You are an expert video analyst. Goal: identify moments with meaningful motion and emotion-aware motion.

Context:
- Video URL: ${videoUrl}
- Transcript (first 10 segments if available): ${transcript ? JSON.stringify(transcript.slice(0, 10), null, 2) : 'N/A'}

Instructions:
1. Scan the video for motion that matters to a viewer:
   - People moving, gestures, actions
   - Scene changes that introduce new content
   - Fast cuts or camera movements that create energy
   - Visual effects, animations, or on-screen graphics
2. Prioritize motion paired with emotion (excitement, surprise, laughter, tension).
3. For each event, output:
   - startSec (number)
   - endSec (number, keep under 10 seconds per event)
   - motionType (one of: person_action, scene_change, camera_movement, visual_effect, fast_cut)
   - intensity (0–1, how energetic/noticeable)
   - emotionTag (optional: excitement, surprise, laughter, tension, neutral)
   - note (optional, why this moment matters)

Return ONLY valid JSON array of motion events. No markdown. If no meaningful motion, return an empty array.

Example:
[
  {"startSec": 12.3, "endSec": 15.0, "motionType": "person_action", "intensity": 0.8, "emotionTag": "excitement", "note": "Speaker gestures dramatically while raising voice"},
  {"startSec": 45.1, "endSec": 46.5, "motionType": "fast_cut", "intensity": 0.9, "emotionTag": "surprise", "note": "Abrupt cut to a surprising reveal"}
]
`;

    const response = await novaChatCompletion({
      messages: [{ role: 'user', content: motionPrompt }],
    });

    const motionRaw = extractJsonFromString(response);
    const motionEvents = Array.isArray(motionRaw) ? (motionRaw as unknown[]) : [];

    // Validate and normalize motion events
    const normalizedMotion: Array<{ startSec: number; endSec: number; motionType: string; intensity: number; emotionTag: string | null; note: string | null }> = [];
    for (const e of motionEvents) {
      if (typeof e !== 'object' || e === null) continue;
      const any = e as Record<string, unknown>;
      const startSec = typeof any.startSec === 'number' ? any.startSec : null;
      const endSec = typeof any.endSec === 'number' ? any.endSec : null;
      const motionType = typeof any.motionType === 'string' ? any.motionType : null;
      const intensity = typeof any.intensity === 'number' ? any.intensity : null;
      const emotionTag = typeof any.emotionTag === 'string' ? any.emotionTag : null;
      const note = typeof any.note === 'string' ? any.note : null;
      if (startSec === null || endSec === null || motionType === null || intensity === null) continue;
      if (startSec < 0 || endSec <= startSec) continue;

      const maxChunkSec = 10;
      if (endSec - startSec <= maxChunkSec) {
        normalizedMotion.push({ startSec, endSec, motionType, intensity, emotionTag, note });
        continue;
      }

      // Split long spans into smaller chunks so we don't discard useful motion.
      for (let t = startSec; t < endSec; t += maxChunkSec) {
        const chunkStart = t;
        const chunkEnd = Math.min(endSec, t + maxChunkSec);
        if (chunkEnd <= chunkStart) continue;
        normalizedMotion.push({
          startSec: chunkStart,
          endSec: chunkEnd,
          motionType,
          intensity,
          emotionTag,
          note,
        });
      }
    }

    // For downstream compatibility, also provide a simple timestamps array and intensity scores
    const motionTimestamps = normalizedMotion.map((e) => e.startSec);
    const motionIntensities = normalizedMotion.map((e) => e.intensity);

    await updateDoc(projectRef, {
      novaMotionEvents: normalizedMotion,
      motionTimestamps,
      motionIntensities,
      status: 'nova_motion_detected',
      pipelineLock: null,
      updatedAt: serverTimestamp(),
      lastStep: 'nova-motion-detection',
      lastError: null,
    });

    return NextResponse.json({ success: true, novaMotionEvents: normalizedMotion, motionTimestamps, motionIntensities });
  } catch (error) {
    console.error('Error in nova-motion-detection:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError);
        await updateDoc(projectRef, {
          status: 'nova_motion_failed',
          pipelineLock: null,
          updatedAt: serverTimestamp(),
          lastStep: 'nova-motion-detection',
          lastError: errorMessage,
        });
      }
    } catch {
      // ignore
    }
    return NextResponse.json({ error: `Failed to detect Nova motion: ${errorMessage}` }, { status: 500 });
  }
}

function extractJsonFromString(text: string): unknown {
  console.log('[nova-motion-detection] Nova response preview:', text.slice(0, 400));
  const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
  if (jsonMatch) {
    console.log('[nova-motion-detection] Found JSON in markdown block');
    return JSON.parse(jsonMatch[1]);
  }
  const trimmed = text.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      console.log('[nova-motion-detection] Trying trimmed JSON parse');
      return JSON.parse(trimmed);
    } catch {
      // continue
    }
  }

  const firstBracket = text.indexOf('[');
  const lastBracket = text.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    try {
      console.log('[nova-motion-detection] Found JSON between first/last bracket');
      return JSON.parse(text.slice(firstBracket, lastBracket + 1));
    } catch {
      // continue
    }
  }
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    console.log('[nova-motion-detection] Found JSON between first/last brace');
    return JSON.parse(text.slice(firstBrace, lastBrace + 1));
  }
  // Fallback: try parsing the whole text as JSON
  try {
    console.log('[nova-motion-detection] Trying full-text JSON parse');
    return JSON.parse(text);
  } catch {
    console.error('[nova-motion-detection] No JSON found in Nova response');
    throw new Error('No JSON found in response');
  }
}
