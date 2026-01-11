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
    const lockKey = 'nova-emotion-detection';
    const runId = crypto.randomUUID();
    const nowMs = Date.now();
    const lockTtlMs = 8 * 60 * 1000; // 8 minutes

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
        status: 'nova_emotion_detection',
        pipelineLock: { key: lockKey, runId, untilMs: nowMs + lockTtlMs },
        lastStep: 'nova-emotion-detection',
        updatedAt: serverTimestamp(),
      });

      return { ok: true } as const;
    });

    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, status: 'nova_emotion_detection', runId: lockResult.runId });
    }

    const snap = await getDoc(projectRef);
    if (!snap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const project = snap.data();
    const videoUrl = project.videoUrl;
    const transcript = Array.isArray(project.transcript) ? (project.transcript as unknown[]) : null;
    const audioMetadata = project.audioMetadata && typeof project.audioMetadata === 'object' ? (project.audioMetadata as Record<string, unknown>) : null;
    const novaMotionEvents = Array.isArray(project.novaMotionEvents) ? (project.novaMotionEvents as Array<Record<string, unknown>>) : [];

    if (!videoUrl || typeof videoUrl !== 'string') {
      throw new Error('No video URL found');
    }

    // Prompt Nova to detect emotions using multimodal input (video + transcript)
    const emotionPrompt = `
You are an expert in emotion analysis for short-form video. Goal: detect emotional moments with timestamps.

Context:
- Video URL: ${videoUrl}
- Transcript (first 15 segments if available): ${transcript ? JSON.stringify(transcript.slice(0, 15), null, 2) : 'N/A'}

Instructions:
1. Watch the video and read the transcript.
2. Identify moments with clear emotional shifts:
   - Excitement/joy (laughter, cheering, high energy)
   - Surprise/awe (shock, “wow”, reveals)
   - Tension/suspense (dramatic pauses, “uh oh”, conflict)
   - Laughter (explicit laughs, giggles)
   - Curiosity/intrigue (leaning in, questions)
3. For each moment, output:
   - startSec (number)
   - endSec (number, keep under 8 seconds per event)
   - emotion (one of: excitement, surprise, tension, laughter, curiosity)
   - strength (0–1, how strong the emotion is)
   - source (one of: speech, audio, visual, combined)
   - note (optional, what triggered it)

Return ONLY valid JSON array of emotion events. No markdown. If no clear emotions, return an empty array.

Example:
[
  {"startSec": 8.2, "endSec": 10.5, "emotion": "excitement", "strength": 0.9, "source": "speech", "note": "Speaker shouts “I can’t believe it!”"},
  {"startSec": 22.0, "endSec": 23.8, "emotion": "laughter", "strength": 0.8, "source": "audio", "note": "Audience laughs loudly"},
  {"startSec": 41.3, "endSec": 44.0, "emotion": "surprise", "strength": 0.85, "source": "combined", "note": "Visual reveal with gasp"}
]
`;

    const response = await novaChatCompletion({
      messages: [{ role: 'user', content: emotionPrompt }],
    });

    const emotionRaw = extractJsonFromString(response);
    const emotionEvents = Array.isArray(emotionRaw) ? (emotionRaw as unknown[]) : [];

    // Validate and normalize emotion events
    const normalizedEmotions = emotionEvents
      .map((e) => {
        if (typeof e !== 'object' || e === null) return null;
        const any = e as Record<string, unknown>;
        const startSec = typeof any.startSec === 'number' ? any.startSec : null;
        const endSec = typeof any.endSec === 'number' ? any.endSec : null;
        const emotion = typeof any.emotion === 'string' ? any.emotion : null;
        const strength = typeof any.strength === 'number' ? any.strength : null;
        const source = typeof any.source === 'string' ? any.source : null;
        const note = typeof any.note === 'string' ? any.note : null;
        if (
          startSec === null ||
          endSec === null ||
          emotion === null ||
          strength === null ||
          source === null ||
          startSec < 0 ||
          endSec <= startSec ||
          (endSec - startSec) > 8
        )
          return null;
        return { startSec, endSec, emotion, strength, source, note };
      })
      .filter((e): e is NonNullable<typeof e> => e !== null);

    // For downstream compatibility, also provide a grouped-by-emotion map
    const emotionsByType: Record<string, { startSec: number; endSec: number; strength: number }[]> = {};
    for (const ev of normalizedEmotions) {
      if (!emotionsByType[ev.emotion]) emotionsByType[ev.emotion] = [];
      emotionsByType[ev.emotion].push({ startSec: ev.startSec, endSec: ev.endSec, strength: ev.strength });
    }

    const unifiedTimeline: Array<{ startSec: number; endSec: number; emotion: string; strength: number; source: string; note: string | null }> = [];
    for (const ev of normalizedEmotions) {
      unifiedTimeline.push({
        startSec: ev.startSec,
        endSec: ev.endSec,
        emotion: ev.emotion,
        strength: ev.strength,
        source: ev.source,
        note: ev.note ?? null,
      });
    }

    const motionEmotionToEmotion = (tag: string): string | null => {
      const t = tag.toLowerCase();
      if (t === 'neutral') return null;
      if (t === 'laughter') return 'laughter';
      if (t === 'excited' || t === 'excitement') return 'excitement';
      if (t === 'surprise') return 'surprise';
      if (t === 'tension') return 'tension';
      if (t === 'curiosity') return 'curiosity';
      return null;
    };

    for (const m of novaMotionEvents) {
      const startSec = typeof m.startSec === 'number' ? (m.startSec as number) : null;
      const endSec = typeof m.endSec === 'number' ? (m.endSec as number) : null;
      const intensity = typeof m.intensity === 'number' ? (m.intensity as number) : null;
      const tag = typeof m.emotionTag === 'string' ? (m.emotionTag as string) : null;
      const emotion = tag ? motionEmotionToEmotion(tag) : null;
      if (startSec === null || endSec === null || intensity === null || emotion === null) continue;
      if (startSec < 0 || endSec <= startSec) continue;
      unifiedTimeline.push({ startSec, endSec, emotion, strength: Math.max(0, Math.min(1, intensity)), source: 'motion', note: typeof m.note === 'string' ? (m.note as string) : null });
    }

    const keywordEmotions = (() => {
      if (!audioMetadata) return {} as Record<string, unknown>;
      const e = audioMetadata.emotions;
      return e && typeof e === 'object' ? (e as Record<string, unknown>) : ({} as Record<string, unknown>);
    })();

    for (const v of Object.values(keywordEmotions)) {
      if (!Array.isArray(v)) continue;
      for (const item of v) {
        if (!item || typeof item !== 'object') continue;
        const e = item as Record<string, unknown>;
        const startSec = typeof e.startSec === 'number' ? (e.startSec as number) : null;
        const endSec = typeof e.endSec === 'number' ? (e.endSec as number) : null;
        const emotion = typeof e.emotion === 'string' ? (e.emotion as string) : null;
        if (startSec === null || endSec === null || emotion === null) continue;
        if (startSec < 0 || endSec <= startSec) continue;
        unifiedTimeline.push({ startSec, endSec, emotion, strength: 0.4, source: 'text', note: null });
      }
    }

    unifiedTimeline.sort((a, b) => (a.startSec - b.startSec) || (b.strength - a.strength));

    const mergedTimeline: typeof unifiedTimeline = [];
    for (const ev of unifiedTimeline) {
      const prev = mergedTimeline[mergedTimeline.length - 1];
      if (!prev) {
        mergedTimeline.push({ ...ev });
        continue;
      }
      const sameEmotion = prev.emotion === ev.emotion;
      const overlapsOrTouches = ev.startSec <= prev.endSec + 0.5;
      if (sameEmotion && overlapsOrTouches) {
        prev.endSec = Math.max(prev.endSec, ev.endSec);
        prev.strength = Math.max(prev.strength, ev.strength);
        continue;
      }
      mergedTimeline.push({ ...ev });
    }

    const unifiedByType: Record<string, { startSec: number; endSec: number; strength: number }[]> = {};
    for (const ev of mergedTimeline) {
      if (!unifiedByType[ev.emotion]) unifiedByType[ev.emotion] = [];
      unifiedByType[ev.emotion].push({ startSec: ev.startSec, endSec: ev.endSec, strength: ev.strength });
    }

    await updateDoc(projectRef, {
      novaEmotionEvents: normalizedEmotions,
      emotionsByType,
      unifiedEmotionTimeline: mergedTimeline,
      unifiedEmotionsByType: unifiedByType,
      status: 'nova_emotions_detected',
      pipelineLock: null,
      updatedAt: serverTimestamp(),
      lastStep: 'nova-emotion-detection',
      lastError: null,
    });

    return NextResponse.json({ success: true, novaEmotionEvents: normalizedEmotions, emotionsByType });
  } catch (error) {
    console.error('Error in nova-emotion-detection:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError);
        await updateDoc(projectRef, {
          status: 'nova_emotions_failed',
          pipelineLock: null,
          updatedAt: serverTimestamp(),
          lastStep: 'nova-emotion-detection',
          lastError: errorMessage,
        });
      }
    } catch {
      // ignore
    }
    return NextResponse.json({ error: `Failed to detect Nova emotions: ${errorMessage}` }, { status: 500 });
  }
}

function extractJsonFromString(text: string): unknown {
  console.log('[nova-emotion-detection] Nova response preview:', text.slice(0, 400));
  const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
  if (jsonMatch) {
    console.log('[nova-emotion-detection] Found JSON in markdown block');
    return JSON.parse(jsonMatch[1]);
  }
  const trimmed = text.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      console.log('[nova-emotion-detection] Trying trimmed JSON parse');
      return JSON.parse(trimmed);
    } catch {
      // continue
    }
  }

  const firstBracket = text.indexOf('[');
  const lastBracket = text.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    try {
      console.log('[nova-emotion-detection] Found JSON between first/last bracket');
      return JSON.parse(text.slice(firstBracket, lastBracket + 1));
    } catch {
      // continue
    }
  }

  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    console.log('[nova-emotion-detection] Found JSON between first/last brace');
    return JSON.parse(text.slice(firstBrace, lastBrace + 1));
  }

  // Fallback: try parsing the whole text as JSON
  try {
    console.log('[nova-emotion-detection] Trying full-text JSON parse');
    return JSON.parse(text);
  } catch {
    console.error('[nova-emotion-detection] No JSON found in Nova response');
    throw new Error('No JSON found in response');
  }
}
