import { NextResponse } from 'next/server';
import type { DocumentSnapshot, Transaction } from 'firebase-admin/firestore';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebaseAdmin';
import crypto from 'crypto';

export const runtime = 'nodejs'

interface StructuredClip {
  startSec: number;
  endSec: number;
  preliminaryScore: number;
  reasons: string[];
  signals: {
    motionPeak: boolean;
    soundPeak: boolean;
    emotion: string | null;
    sceneChange: boolean;
  };
  // Structured info
  transcriptSnippet: string;
  keywords: string[];
  motionStats: { avg: number; max: number; trend: 'rising' | 'falling' | 'stable' };
  audioStats: { peakCount: number; avgPeak: number };
  emotionTags: string[];
  sceneContext: 'opening' | 'mid' | 'ending' | 'transition';
}

type ProjectData = {
  candidateClips?: unknown;
  videoMetadata?: unknown;
  audioMetadata?: unknown;
  transcript?: unknown;
  status?: unknown;
  structuredClips?: unknown;
  stepAttempts?: unknown;
  pipelineLock?: unknown;
};

async function withFirestoreRetries<T>(fn: () => Promise<T>): Promise<T> {
  const maxAttemptsRaw = Number(process.env.FIRESTORE_RETRY_ATTEMPTS ?? 5)
  const maxAttempts = Number.isFinite(maxAttemptsRaw) ? Math.max(1, Math.min(10, Math.floor(maxAttemptsRaw))) : 5
  const baseDelayMsRaw = Number(process.env.FIRESTORE_RETRY_BASE_DELAY_MS ?? 800)
  const baseDelayMs = Number.isFinite(baseDelayMsRaw) ? Math.max(100, Math.min(5000, Math.floor(baseDelayMsRaw))) : 800

  let lastError: unknown = null
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (e) {
      lastError = e
      const code = (e as { code?: unknown } | null)?.code
      if (code !== 'unavailable' || attempt >= maxAttempts) throw e
      const delay = baseDelayMs * Math.pow(2, attempt - 1)
      await new Promise((r) => setTimeout(r, delay))
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Firestore request failed')
}

type CandidateClip = {
  startSec: number;
  endSec: number;
  preliminaryScore: number;
  reasons: string[];
  signals: {
    motionPeak: boolean;
    soundPeak: boolean;
    emotion: string | null;
    sceneChange: boolean;
  };
};

export async function POST(request: Request) {
  let projectIdForError: string | null = null;
  try {
    const { projectId } = await request.json();
    projectIdForError = typeof projectId === 'string' ? projectId : null;
    if (!projectId) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 });
    }

    const db = adminDb()
    const projectRef = db.collection('editorProjects').doc(projectId);
    const projectSnap = await withFirestoreRetries<DocumentSnapshot>(() => projectRef.get());
    if (!projectSnap.exists) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const project = projectSnap.data() as ProjectData;
    const candidateClips = Array.isArray(project.candidateClips) ? (project.candidateClips as CandidateClip[]) : null;
    const videoMetadata = project.videoMetadata;
    const audioMetadata = project.audioMetadata ?? (project as Record<string, unknown>).audioMetadataPartial;
    const transcript = project.transcript ?? (project as Record<string, unknown>).transcriptPartial;
    if (!candidateClips || !videoMetadata || !audioMetadata || !transcript) {
      return NextResponse.json({ error: 'Missing required data' }, { status: 400 });
    }

    if (project?.status === 'clip_metadata_extracted' && Array.isArray(project?.structuredClips) && project.structuredClips.length > 0) {
      return NextResponse.json({ success: true, structuredClips: project.structuredClips });
    }

    const lockKey = 'extract_clip_metadata';
    const runId = crypto.randomUUID();
    const nowMs = Date.now();
    const lockTtlMs = 5 * 60 * 1000;
    const maxAttempts = 3;

    type LockResult =
      | { ok: true }
      | { ok: false; alreadyDone: true; structuredClips: unknown }
      | { ok: false; busy: true; runId: unknown }
      | { ok: false; blocked: true; attempts: number }

    const lockResult = await withFirestoreRetries<LockResult>(() =>
      db.runTransaction(async (tx: Transaction): Promise<LockResult> => {
        const snap = await tx.get(projectRef);
        if (!snap.exists) throw new Error('Project not found');
        const data = snap.data() as ProjectData;

        const attempts =
          (typeof data?.stepAttempts === 'object' && data?.stepAttempts !== null
            ? ((data.stepAttempts as Record<string, unknown>)[lockKey] as number | undefined)
            : undefined) ?? 0;
        if (attempts >= maxAttempts) {
          return { ok: false, blocked: true, attempts };
        }

        if (data?.status === 'clip_metadata_extracted' && Array.isArray(data?.structuredClips) && data.structuredClips.length > 0) {
          return { ok: false, alreadyDone: true, structuredClips: data.structuredClips };
        }

        if (data?.status === 'extracting_clip_metadata') {
          const lock =
            data?.pipelineLock && typeof data.pipelineLock === 'object'
              ? (data.pipelineLock as Record<string, unknown>)
              : null;
          const activeLockKey = lock?.key;
          const lockUntilMs = lock?.untilMs;
          if (activeLockKey === lockKey && typeof lockUntilMs === 'number' && lockUntilMs > nowMs) {
            return { ok: false, busy: true, runId: lock?.runId ?? null };
          }
        }

        tx.update(projectRef, {
          status: 'extracting_clip_metadata',
          pipelineLock: { key: lockKey, runId, untilMs: nowMs + lockTtlMs },
          stepAttempts: { ...(data?.stepAttempts ?? {}), [lockKey]: attempts + 1 },
          lastStep: 'extract-clip-metadata',
          updatedAt: FieldValue.serverTimestamp(),
        });
        return { ok: true };
      })
    );

    if ('alreadyDone' in lockResult && lockResult.alreadyDone) {
      return NextResponse.json({ success: true, structuredClips: lockResult.structuredClips });
    }

    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, status: 'extracting_clip_metadata', runId: lockResult.runId });
    }

    if ('blocked' in lockResult && lockResult.blocked) {
      await withFirestoreRetries(() => projectRef.update({
        status: 'metadata_extract_failed',
        pipelineLock: null,
        updatedAt: FieldValue.serverTimestamp(),
        lastStep: 'extract-clip-metadata',
        lastError: `extract-clip-metadata exceeded max attempts (${lockResult.attempts})`,
      }));
      return NextResponse.json({ error: 'extract-clip-metadata exceeded max attempts' }, { status: 429 });
    }

    const vm = videoMetadata as Record<string, unknown>;
    const am = audioMetadata as Record<string, unknown>;
    const motionScores = Array.isArray(vm.motionScores) ? (vm.motionScores as number[]) : [];
    const sceneChanges = Array.isArray(vm.sceneChanges) ? (vm.sceneChanges as number[]) : [];
    const soundPeaks = Array.isArray(am.soundPeaks) ? (am.soundPeaks as number[]) : [];
    const soundPeaksSec = Array.isArray(am.soundPeaksSec) ? (am.soundPeaksSec as number[]) : [];
    const emotions = (am.emotions && typeof am.emotions === 'object' ? (am.emotions as Record<string, unknown>) : {}) as Record<string, unknown>;

    // Debug: Log the structure of emotions data
    console.log('[extract-clip-metadata] emotions keys:', Object.keys(emotions));
    console.log('[extract-clip-metadata] emotions sample:', JSON.stringify(emotions).slice(0, 500));

    const transcriptSegments = Array.isArray(transcript) ? (transcript as Array<Record<string, unknown>>) : [];

    // Helpers
    const secToMotionIdx = (sec: number) => Math.min(Math.floor(sec), motionScores.length - 1);
    const secToTranscriptIdx = (sec: number, segments: Array<Record<string, unknown>>) => {
      const i = segments.findIndex((s, idx: number) => {
        const start = typeof s.startSec === 'number' ? (s.startSec as number) : -Infinity;
        const nextStart = typeof segments[idx + 1]?.startSec === 'number' ? (segments[idx + 1].startSec as number) : Infinity;
        return start <= sec && nextStart > sec;
      });
      return Math.max(0, i);
    };

    const extractKeywords = (text: string): string[] => {
      const words = text.toLowerCase().split(/\s+/);
      const stopWords = new Set(['the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'but', 'in', 'with', 'to', 'for', 'of', 'it', 'this', 'that', 'i', 'you', 'we', 'they']);
      return words.filter((w: string) => w.length > 3 && !stopWords.has(w)).slice(0, 5);
    };

    const motionTrend = (slice: number[]): 'rising' | 'falling' | 'stable' => {
      if (slice.length < 2) return 'stable';
      const firstHalf = slice.slice(0, Math.floor(slice.length / 2));
      const secondHalf = slice.slice(Math.floor(slice.length / 2));
      const avgFirst = firstHalf.reduce((a: number, b: number) => a + b, 0) / firstHalf.length;
      const avgSecond = secondHalf.reduce((a: number, b: number) => a + b, 0) / secondHalf.length;
      if (avgSecond > avgFirst + 3) return 'rising';
      if (avgSecond < avgFirst - 3) return 'falling';
      return 'stable';
    };

    const sceneContext = (sec: number, totalSec: number): 'opening' | 'mid' | 'ending' | 'transition' => {
      const frac = sec / totalSec;
      if (frac < 0.15) return 'opening';
      if (frac > 0.85) return 'ending';
      if (sceneChanges.some((c: number) => Math.abs(c - sec) < 2)) return 'transition';
      return 'mid';
    };

    const totalSec = motionScores.length;

    const candidate = Array.isArray(candidateClips) ? (candidateClips as CandidateClip[]) : [];
    const structuredClips: StructuredClip[] = candidate.map((clip) => {
      const startIdx = secToMotionIdx(clip.startSec);
      const endIdx = secToMotionIdx(clip.endSec);
      const motionSlice = motionScores.slice(startIdx, endIdx + 1);
      const avgMotion = motionSlice.reduce((a: number, b: number) => a + b, 0) / motionSlice.length || 0;
      const maxMotion = Math.max(...motionSlice, 0);
      const trend = motionTrend(motionSlice);

      const transcriptIdx = secToTranscriptIdx(clip.startSec, transcriptSegments);
      const snippet = typeof transcriptSegments[transcriptIdx]?.text === 'string' ? (transcriptSegments[transcriptIdx].text as string) : '';
      const keywords = extractKeywords(snippet);

      // soundPeaks is a raw series of levels (often per-frame), while soundPeaksSec is timestamps.
      // For clip-level stats, use timestamps when available.
      const peakSeconds = soundPeaksSec.length > 0 ? soundPeaksSec : soundPeaks;
      const peakCount = peakSeconds.filter((t: number) => t >= clip.startSec && t <= clip.endSec).length;
      const duration = Math.max(0.001, clip.endSec - clip.startSec);
      // avgPeak is used as a simple scalar; use peak density (peaks/sec) for stability across formats.
      const avgPeak = peakCount ? Math.round((peakCount / duration) * 100) / 100 : 0;

      const emotionTags = Object.values(emotions)
        .flat()
        .filter((v) => {
          if (!v || typeof v !== 'object') return false;
          const e = v as Record<string, unknown>;
          return typeof e.startSec === 'number' && typeof e.endSec === 'number' && e.startSec <= clip.endSec && e.endSec >= clip.startSec;
        })
        .map((v) => {
          const e = v as Record<string, unknown>;
          return typeof e.emotion === 'string' ? e.emotion : null;
        })
        .filter((v): v is string => typeof v === 'string');

      return {
        ...clip,
        transcriptSnippet: snippet,
        keywords,
        motionStats: { avg: avgMotion, max: maxMotion, trend },
        audioStats: { peakCount, avgPeak },
        emotionTags,
        sceneContext: sceneContext(clip.startSec, totalSec),
      };
    });

    await withFirestoreRetries(() => projectRef.update({
      structuredClips,
      status: 'clip_metadata_extracted',
      updatedAt: FieldValue.serverTimestamp(),
      pipelineLock: null,
      lastStep: 'extract-clip-metadata',
      lastError: null,
    }));

    return NextResponse.json({ success: true, structuredClips });

  } catch (error) {
    console.error('Error in extract-clip-metadata:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    try {
      if (projectIdForError) {
        const db = adminDb()
        const projectRef = db.collection('editorProjects').doc(projectIdForError)
        await withFirestoreRetries(() => projectRef.update({ status: 'metadata_extract_failed', pipelineLock: null, updatedAt: FieldValue.serverTimestamp(), lastStep: 'extract-clip-metadata', lastError: errorMessage }));
      }
    } catch {
      // ignore
    }
    return NextResponse.json({ error: `Failed to extract clip metadata: ${errorMessage}` }, { status: 500 });
  }
}
