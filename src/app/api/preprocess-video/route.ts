import { NextResponse } from 'next/server';
import { doc, getDoc, updateDoc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

import { getCachedVideoPath } from '@/lib/videoCache'

import { withLimiter } from '@/lib/limiters'

type ProjectData = {
  status?: unknown;
  videoMetadata?: unknown;
  videoUrl?: unknown;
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

export async function POST(request: Request) {
  let projectIdForError: string | null = null;
  try {
    const { projectId, mode } = await request.json();
    projectIdForError = typeof projectId === 'string' ? projectId : null;
    const fastMode = mode === 'fast';
    if (!projectId) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 });
    }

    const projectRef = doc(db, 'editorProjects', projectId);
    const projectSnap = await withFirestoreRetries(() => getDoc(projectRef));
    if (!projectSnap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const existing = projectSnap.data() as ProjectData;

    if (existing?.status === 'video_preprocessed' && existing?.videoMetadata) {
      return NextResponse.json({ success: true, videoMetadata: existing.videoMetadata });
    }

    const lockKey = 'preprocess_video';
    const runId = crypto.randomUUID();
    const nowMs = Date.now();
    const lockTtlMs = 10 * 60 * 1000;
    const maxAttempts = 3;

    const lockResult = await withFirestoreRetries(() =>
      runTransaction(db, async (tx) => {
        const snap = await tx.get(projectRef);
        if (!snap.exists()) throw new Error('Project not found');
        const data = snap.data() as ProjectData;

        const attempts =
          (typeof data?.stepAttempts === 'object' && data?.stepAttempts !== null
            ? ((data.stepAttempts as Record<string, unknown>)[lockKey] as number | undefined)
            : undefined) ?? 0;
        if (attempts >= maxAttempts) {
          return { ok: false, blocked: true, attempts } as const;
        }

        if (data?.status === 'video_preprocessed' && data?.videoMetadata) {
          return { ok: false, alreadyDone: true, videoMetadata: data.videoMetadata } as const;
        }

        if (data?.status === 'preprocessing_video') {
          const lock =
            data?.pipelineLock && typeof data.pipelineLock === 'object'
              ? (data.pipelineLock as Record<string, unknown>)
              : null;
          const activeLockKey = lock?.key;
          const lockUntilMs = lock?.untilMs;
          if (activeLockKey === lockKey && typeof lockUntilMs === 'number' && lockUntilMs > nowMs) {
            return { ok: false, busy: true, runId: lock?.runId ?? null } as const;
          }
        }

        tx.update(projectRef, {
          status: 'preprocessing_video',
          pipelineLock: { key: lockKey, runId, untilMs: nowMs + lockTtlMs },
          stepAttempts: { ...(data?.stepAttempts ?? {}), [lockKey]: attempts + 1 },
          lastStep: 'preprocess-video',
          updatedAt: serverTimestamp(),
        });
        return { ok: true } as const;
      })
    );

    if ('alreadyDone' in lockResult && lockResult.alreadyDone) {
      return NextResponse.json({ success: true, videoMetadata: lockResult.videoMetadata });
    }
    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, status: 'preprocessing_video', runId: lockResult.runId });
    }

    if ('blocked' in lockResult && lockResult.blocked) {
      await withFirestoreRetries(() => updateDoc(projectRef, {
        status: 'preprocess_failed',
        pipelineLock: null,
        updatedAt: serverTimestamp(),
        lastStep: 'preprocess-video',
        lastError: `preprocess-video exceeded max attempts (${lockResult.attempts})`,
      }));
      return NextResponse.json({ error: 'preprocess-video exceeded max attempts' }, { status: 429 });
    }

    const videoUrl = typeof existing.videoUrl === 'string' ? existing.videoUrl : null;
    if (!videoUrl) {
      return NextResponse.json({ error: 'No videoUrl found' }, { status: 400 });
    }

    // 1. Download video once (cached across steps)
    const tempDir = os.tmpdir();
    const { videoPath } = await getCachedVideoPath({ projectId, videoUrl, fastMode });

    try {
      // 2. Compute motion + scene scores using ffmpeg (no ImageMagick dependency)
      // We run at low FPS to keep this fast and stable.
      const analysisFps = 2;
      const metaPath = path.join(tempDir, `${projectId}_scene_${runId.slice(0, 8)}.txt`);
      const metaFilename = path.basename(metaPath);

      await runFfmpeg(
        [
          '-i',
          videoPath,
          '-vf',
          `fps=${analysisFps},select='gte(scene,0)',metadata=print:file=${metaFilename}`,
          '-an',
          '-f',
          'null',
          '-',
        ],
        tempDir,
      );

      let metaRaw = '';
      try {
        metaRaw = fs.readFileSync(metaPath, 'utf-8');
      } catch {
        metaRaw = '';
      }

      // Parse lines like:
      // frame:0    pts:0    pts_time:0.000000    
      // lavfi.scene_score=0.123456
      const perFrame: Array<{ t: number; score: number }> = [];
      const lines = metaRaw.split('\n');
      let lastPtsTime: number | null = null;
      for (const line of lines) {
        const ptsMatch = line.match(/pts_time:([0-9.]+)/);
        if (ptsMatch) {
          const t = parseFloat(ptsMatch[1]);
          lastPtsTime = Number.isFinite(t) ? t : null;
          continue;
        }
        const scoreMatch = line.match(/lavfi\.scene_score=([0-9.]+)/);
        if (scoreMatch && lastPtsTime !== null) {
          const s = parseFloat(scoreMatch[1]);
          if (Number.isFinite(s)) {
            perFrame.push({ t: lastPtsTime, score: s });
          }
        }
      }

      const totalSec = Math.max(0, Math.ceil(perFrame.length ? perFrame[perFrame.length - 1].t : 0));
      const motionScores: number[] = [];
      const sceneChanges: number[] = [0];
      const sceneThreshold = Number(process.env.SCENE_SCORE_THRESHOLD ?? 0.35);

      for (let sec = 0; sec <= totalSec; sec++) {
        const window = perFrame.filter((f) => f.t >= sec && f.t < sec + 1);
        const avg = window.length ? window.reduce((a, b) => a + b.score, 0) / window.length : 0;
        motionScores.push(avg);

        const max = window.length ? Math.max(...window.map((w) => w.score)) : 0;
        if (max >= sceneThreshold) {
          // mark a scene change near this second
          if (sceneChanges.length === 0 || Math.abs(sceneChanges[sceneChanges.length - 1] - sec) > 1) {
            sceneChanges.push(sec);
          }
        }
      }

      // Cleanup temp files (best-effort)
      fs.unlink(metaPath, () => {});

      // 3. Lightweight audio peak detection (no transcription required)
      const audioAnalysisPath = path.join(tempDir, `${projectId}_audio_${runId.slice(0, 8)}.txt`);
      let audioPeaksSec: number[] = [];
      try {
        await runFfmpeg(
          [
            '-i',
            videoPath,
            '-af',
            'astats=metadata=1:reset=1,ametadata=print:file=' + path.basename(audioAnalysisPath) + ':key=lavfi.astats.Overall.Peak_level:direct=1',
            '-f',
            'null',
            '-',
          ],
          tempDir,
        );

        const raw = fs.readFileSync(audioAnalysisPath, 'utf-8');
        const lines = raw.split('\n').filter(Boolean);
        const entries: Array<{ tSec: number; level: number }> = lines
          .map((line) => {
            const levelMatch = line.match(/lavfi\.astats\.Overall\.Peak_level=(-?\d+(?:\.\d+)?)/);
            if (!levelMatch) return null;
            const level = parseFloat(levelMatch[1]);
            if (Number.isNaN(level)) return null;

            const ptsMatch = line.match(/pts_time:(\d+(?:\.\d+)?)/);
            if (ptsMatch) {
              const tSec = parseFloat(ptsMatch[1]);
              return Number.isNaN(tSec) ? null : { tSec, level };
            }

            const frameMatch = line.match(/frame:(\d+)/);
            if (frameMatch) {
              const frame = parseInt(frameMatch[1], 10);
              return Number.isNaN(frame) ? null : { tSec: frame / analysisFps, level };
            }

            return null;
          })
          .filter((entry): entry is { tSec: number; level: number } => entry !== null);

        if (entries.length > 0) {
          const spikes = entries
            .filter((entry) => entry.level > -12)
            .map((entry) => Math.max(0, Number(entry.tSec.toFixed(1))));
          audioPeaksSec = Array.from(new Set(spikes)).sort((a, b) => a - b);
        }
      } catch (audioErr) {
        console.warn('[preprocess-video] Failed to compute audio peaks', audioErr);
      } finally {
        fs.unlink(audioAnalysisPath, () => {});
      }

      // 4. Store metadata
      const videoMetadata = {
        sceneChanges,
        motionScores,
        fps: analysisFps,
        totalFrames: perFrame.length,
        audioPeaksSec,
      };

      await withFirestoreRetries(() => updateDoc(projectRef, {
      videoMetadata,
      status: 'video_preprocessed',
      updatedAt: serverTimestamp(),
      pipelineLock: null,
      lastStep: 'preprocess-video',
      lastError: null,
    }));

      return NextResponse.json({ success: true, videoMetadata });

    } catch (e) {
      throw e;
    }

  } catch (error) {
    console.error('Error in preprocess-video:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError);
        await withFirestoreRetries(() => updateDoc(projectRef, { status: 'preprocess_failed', pipelineLock: null, updatedAt: serverTimestamp(), lastStep: 'preprocess-video', lastError: errorMessage }));
      }
    } catch {
      // ignore
    }
    return NextResponse.json({ error: `Failed to preprocess video: ${errorMessage}` }, { status: 500 });
  }
}

function runFfmpeg(args: string[], cwd?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    withLimiter('ffmpeg', async () => {
      const ffmpegPath = path.join(process.cwd(), 'ffmpeg.exe');
      const proc = spawn(ffmpegPath, args, { cwd: cwd ?? process.cwd() });
      let stderr = '';
      proc.stderr.on('data', (data) => {
        stderr += data;
      });
      proc.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with code ${code}: ${stderr}`));
      });
    }).catch(reject)
  });
}
