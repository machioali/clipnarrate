import { NextResponse } from 'next/server';
import { doc, updateDoc, getDoc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';
import crypto from 'crypto';

import { getCachedVideoPath } from '@/lib/videoCache'

import { withLimiter } from '@/lib/limiters'

type ProjectData = {
  videoUrl?: unknown;
  status?: unknown;
  transcript?: unknown;
  audioMetadata?: unknown;
  videoMetadata?: unknown;
  stepAttempts?: unknown;
  pipelineLock?: unknown;
};

type TranscriptSegment = {
  startSec: number;
  endSec: number;
  text: string;
  words?: Array<{ startSec: number; endSec: number; text: string }>;
};

function buildAudioProsody(args: {
  transcript: TranscriptSegment[]
  windowMaxSeconds?: number | null
  silenceSec?: number[]
  volumeSpikeSec?: number[]
}) {
  const transcript = Array.isArray(args.transcript) ? args.transcript : []
  const windowMaxSeconds = typeof args.windowMaxSeconds === 'number' && Number.isFinite(args.windowMaxSeconds) && args.windowMaxSeconds > 0
    ? args.windowMaxSeconds
    : null

  const silenceSec = Array.isArray(args.silenceSec) ? args.silenceSec.filter((n) => typeof n === 'number' && Number.isFinite(n)) : []
  const volumeSpikeSec = Array.isArray(args.volumeSpikeSec) ? args.volumeSpikeSec.filter((n) => typeof n === 'number' && Number.isFinite(n)) : []

  const countWords = (t: string) => {
    const parts = t.trim().split(/\s+/).filter(Boolean)
    return parts.length
  }

  const toFixed2 = (n: number) => Math.round(n * 100) / 100

  const segments = transcript
    .filter((s) => Number.isFinite(s.startSec) && Number.isFinite(s.endSec) && s.endSec > s.startSec)
    .sort((a, b) => a.startSec - b.startSec)
    .slice(0, 600)
    .map((s, idx, arr) => {
      const dur = Math.max(0.001, s.endSec - s.startSec)
      const words = countWords(s.text || '')
      const wordsPerSec = words / dur
      const prevEnd = idx > 0 ? arr[idx - 1].endSec : 0
      const nextStart = idx < arr.length - 1 ? arr[idx + 1].startSec : (windowMaxSeconds ?? s.endSec)
      const gapBeforeSec = Math.max(0, s.startSec - prevEnd)
      const gapAfterSec = typeof nextStart === 'number' ? Math.max(0, nextStart - s.endSec) : 0

      const segMid = (s.startSec + s.endSec) / 2
      const spikeNear = volumeSpikeSec.some((t) => Math.abs(t - segMid) <= 0.75) ? 1 : 0
      const silenceNearEnd = silenceSec.some((t) => Math.abs(t - s.endSec) <= 0.6) ? 1 : 0

      const emphasisScore = Math.max(0, Math.min(1, (spikeNear * 0.55) + (silenceNearEnd * 0.25) + (Math.min(4, wordsPerSec) / 4) * 0.2))

      return {
        startSec: toFixed2(s.startSec),
        endSec: toFixed2(s.endSec),
        words,
        chars: typeof s.text === 'string' ? s.text.length : 0,
        wordsPerSec: toFixed2(wordsPerSec),
        gapBeforeSec: toFixed2(gapBeforeSec),
        gapAfterSec: toFixed2(gapAfterSec),
        emphasisScore: toFixed2(emphasisScore),
      }
    })

  const pauses = (() => {
    const sorted = silenceSec.slice().sort((a, b) => a - b)
    const buckets: Array<{ start: number; end: number }> = []
    const maxGap = 0.35
    for (const t of sorted) {
      const last = buckets[buckets.length - 1]
      if (!last) buckets.push({ start: t, end: t })
      else if (t - last.end <= maxGap) last.end = t
      else buckets.push({ start: t, end: t })
    }
    return buckets
      .map((b) => ({
        startSec: toFixed2(b.start),
        endSec: toFixed2(b.end),
        durationSec: toFixed2(Math.max(0, b.end - b.start)),
      }))
      .filter((p) => p.durationSec >= 0.2)
      .slice(0, 120)
  })()

  return {
    version: 1,
    windowMaxSeconds: windowMaxSeconds ?? null,
    segmentCount: segments.length,
    pauseCount: pauses.length,
    volumeSpikeSec: volumeSpikeSec.slice(0, 200).map(toFixed2),
    pauses,
    segments,
    computedAt: new Date().toISOString(),
  }
}

function getEnvNumber(key: string, fallback: number): number {
  const n = Number(process.env[key])
  return Number.isFinite(n) && n > 0 ? n : fallback
}

function isTranscriptSegmentArray(value: unknown): value is TranscriptSegment[] {
  return Array.isArray(value)
    && value.every((v) => v && typeof v === 'object'
      && typeof (v as TranscriptSegment).startSec === 'number'
      && typeof (v as TranscriptSegment).endSec === 'number'
      && typeof (v as TranscriptSegment).text === 'string'
      && (
        typeof (v as TranscriptSegment).words === 'undefined'
        || (
          Array.isArray((v as TranscriptSegment).words)
          && (v as TranscriptSegment).words!.every((w) => w && typeof w === 'object'
            && typeof (w as { startSec: number }).startSec === 'number'
            && typeof (w as { endSec: number }).endSec === 'number'
            && typeof (w as { text: string }).text === 'string')
        )
      )
    )
}

export async function POST(request: Request) {
  let projectIdForError: string | null = null;
  try {
    const body = await request.json();
    const { projectId, maxSeconds, force } = body;

    projectIdForError = typeof projectId === 'string' ? projectId : null;

    if (!projectId) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 });
    }

    // 1. Fetch the project document to get the videoUrl
    const projectRef = doc(db, 'editorProjects', projectId);
    const projectSnap = await getDoc(projectRef);

    if (!projectSnap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const projectData = projectSnap.data() as ProjectData;
    const videoUrl = projectData.videoUrl;

    const maxSecondsNum = typeof maxSeconds === 'number' && Number.isFinite(maxSeconds) && maxSeconds > 0 ? maxSeconds : null
    const forceTranscribe = force === true

    // If a full transcript exists, never re-transcribe.
    if (!forceTranscribe && projectData?.transcript && projectData?.audioMetadata) {
      return NextResponse.json({ success: true, transcript: projectData.transcript, audioMetadata: projectData.audioMetadata });
    }

    // If a partial transcript exists for the requested window, never re-transcribe.
    if (
      !forceTranscribe
      &&
      maxSecondsNum !== null
      && Object.prototype.hasOwnProperty.call(projectData as Record<string, unknown>, 'transcriptPartial')
      && (projectData as Record<string, unknown>).transcriptPartial
      && (projectData as Record<string, unknown>).transcriptPartialMaxSeconds === maxSecondsNum
    ) {
      return NextResponse.json({
        success: true,
        transcriptPartial: (projectData as Record<string, unknown>).transcriptPartial,
        audioMetadataPartial: (projectData as Record<string, unknown>).audioMetadataPartial,
        maxSeconds: maxSecondsNum,
      });
    }

    const lockKey = 'transcribe';
    const runId = crypto.randomUUID();
    const nowMs = Date.now();
    const lockTtlMs = 10 * 60 * 1000;
    const maxAttempts = 3;

    const lockResult = await runTransaction(db, async (tx) => {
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

      if (!forceTranscribe && data?.transcript && data?.audioMetadata) {
        return { ok: false, alreadyDone: true, transcript: data.transcript, audioMetadata: data.audioMetadata } as const;
      }

      if (data?.status === 'transcribing' || data?.status === 'analyzing_audio') {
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
        status: 'transcribing',
        pipelineLock: { key: lockKey, runId, untilMs: nowMs + lockTtlMs },
        stepAttempts: { ...(data?.stepAttempts ?? {}), [lockKey]: attempts + 1 },
        lastStep: 'transcribe',
        updatedAt: serverTimestamp(),
      });
      return { ok: true } as const;
    });

    if ('alreadyDone' in lockResult && lockResult.alreadyDone) {
      return NextResponse.json({ success: true, transcript: lockResult.transcript, audioMetadata: lockResult.audioMetadata });
    }
    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, status: 'transcribing', runId: lockResult.runId });
    }

    if ('blocked' in lockResult && lockResult.blocked) {
      await updateDoc(projectRef, {
        status: 'transcription_failed',
        pipelineLock: null,
        updatedAt: serverTimestamp(),
        lastStep: 'transcribe',
        lastError: `transcribe exceeded max attempts (${lockResult.attempts})`,
      });
      return NextResponse.json({ error: 'transcribe exceeded max attempts' }, { status: 429 });
    }

    if (typeof videoUrl !== 'string' || videoUrl.length === 0) {
      return NextResponse.json({ error: 'No video URL found for this project' }, { status: 400 });
    }

    // 2. Download video once (cached across steps)
    const tempDir = os.tmpdir();
    const uniqueId = crypto.randomUUID().slice(0, 8);
    const { videoPath: tempFilePath } = await getCachedVideoPath({ projectId, videoUrl });

    // 2b. Detect if video has an audio stream; if not, return empty transcript immediately
    async function hasAudioStream(filePath: string): Promise<boolean> {
      const ffprobeCmd = process.env.FFPROBE_PATH && process.env.FFPROBE_PATH.trim().length > 0
        ? process.env.FFPROBE_PATH.trim()
        : 'ffprobe'

      return new Promise((resolve) => {
        const p = spawn(ffprobeCmd, [
          '-v', 'error',
          '-select_streams', 'a',
          '-show_entries', 'stream=codec_type',
          '-of', 'default=noprint_wrappers=1:nokey=1',
          filePath,
        ], { stdio: ['ignore', 'pipe', 'pipe'] });
        let stdout = '';
        p.stdout.on('data', (d) => { stdout += d.toString(); });
        p.on('error', (err) => {
          // If ffprobe isn't available, fail open so we don't break transcription.
          if ((err as NodeJS.ErrnoException | null)?.code === 'ENOENT') {
            console.warn('[transcribe] ffprobe not found; skipping audio-stream detection')
            resolve(true)
            return
          }

          console.warn(`[transcribe] ffprobe failed; skipping audio-stream detection: ${err instanceof Error ? err.message : String(err)}`)
          resolve(true)
        });
        p.on('close', (code) => {
          if (code === 0) {
            resolve(stdout.trim().length > 0);
          } else {
            // ffprobe non-zero exit often means no audio stream; treat as no audio
            resolve(false);
          }
        });
      });
    }

    const hasAudio = await hasAudioStream(tempFilePath);
    if (!hasAudio) {
      console.log(`[transcribe] No audio stream detected for ${projectId}, returning empty transcript`);
      await updateDoc(projectRef, {
        status: 'transcribe_done',
        transcript: [],
        audioMetadata: { hasAudio: false },
        updatedAt: serverTimestamp(),
        lastStep: 'transcribe',
        lastError: null,
      });
      return NextResponse.json({ success: true, transcript: [], audioMetadata: { hasAudio: false } });
    }

    async function runPythonTranscribe(args: {
      maxSeconds?: number | null
      startSeconds?: number | null
      durationSeconds?: number | null
    }): Promise<{ transcript: TranscriptSegment[]; errorOutput: string }> {
      const result = await withLimiter('transcribe', async () => {
        const pythonExecutable = 'D:/projects/ClipNarrate/.venv/Scripts/python.exe';
        const pythonArgs = ['transcribe_to_segments.py', tempFilePath]

        if (typeof args.maxSeconds === 'number' && Number.isFinite(args.maxSeconds) && args.maxSeconds > 0) {
          pythonArgs.push(String(args.maxSeconds))
        }

        if (
          typeof args.startSeconds === 'number' && Number.isFinite(args.startSeconds) && args.startSeconds >= 0
          && typeof args.durationSeconds === 'number' && Number.isFinite(args.durationSeconds) && args.durationSeconds > 0
        ) {
          // Python expects: <video> <maxSeconds?> <startSeconds> <durationSeconds>
          if (pythonArgs.length < 3) pythonArgs.push('0')
          pythonArgs.push(String(args.startSeconds))
          pythonArgs.push(String(args.durationSeconds))
        }

        const pythonProcess = spawn(pythonExecutable, pythonArgs);
        let tj = '';
        let eo = '';

        for await (const chunk of pythonProcess.stdout) {
          tj += chunk;
        }
        for await (const chunk of pythonProcess.stderr) {
          eo += chunk;
        }

        const code = await new Promise((resolve) => {
          pythonProcess.on('close', resolve);
        });

        return { transcriptJson: tj, errorOutput: eo, exitCode: code }
      })

      if (result.exitCode !== 0) {
        throw new Error(`Transcription script failed with exit code ${result.exitCode}: ${result.errorOutput}`)
      }

      const raw = JSON.parse(result.transcriptJson) as unknown
      const transcript = isTranscriptSegmentArray(raw) ? raw : []
      return { transcript, errorOutput: result.errorOutput }
    }

    // 3. Transcription
    let transcript: TranscriptSegment[] = []

    if (maxSecondsNum !== null) {
      // Fast path: partial transcription
      const out = await runPythonTranscribe({ maxSeconds: maxSecondsNum })
      transcript = out.transcript
    } else {
      // Full path: chunked transcription (time-windowed) to improve throughput on long videos.
      const chunkSeconds = getEnvNumber('TRANSCRIBE_CHUNK_SECONDS', 120)
      const totalSec = (typeof projectData.videoMetadata === 'object' && projectData.videoMetadata)
        ? (() => {
          const vm = projectData.videoMetadata as Record<string, unknown>
          // motionScores is per-second-ish; if present we can estimate duration cheaply.
          const ms = Array.isArray(vm.motionScores) ? (vm.motionScores as unknown[]) : null
          return ms ? ms.length : 0
        })()
        : 0

      // If we don't know duration, fall back to single full transcribe.
      if (!Number.isFinite(totalSec) || totalSec <= 0 || chunkSeconds <= 0) {
        const out = await runPythonTranscribe({})
        transcript = out.transcript
      } else {
        const starts: number[] = []
        for (let s = 0; s < totalSec; s += chunkSeconds) starts.push(s)

        const debug = process.env.PIPELINE_DEBUG === '1'
        if (debug) console.log(`[transcribe] chunked transcription totalSec=${totalSec} chunkSeconds=${chunkSeconds} chunks=${starts.length}`)

        const results = await Promise.all(
          starts.map(async (startSec) => {
            const dur = Math.min(chunkSeconds, Math.max(1, totalSec - startSec))
            const out = await runPythonTranscribe({ startSeconds: startSec, durationSeconds: dur })
            return { startSec, dur, transcript: out.transcript }
          })
        )

        // The python chunk transcriber MAY return timestamps relative to the chunk.
        // Newer versions can also emit absolute times (already offset).
        // Detect and offset only when needed.
        const merged = results.flatMap((r) => {
          const isLikelyRelative = (seg: TranscriptSegment) => {
            const s = seg.startSec
            const e = seg.endSec
            // If the chunk starts > 0 and all timestamps are within the chunk duration,
            // it's almost certainly relative.
            return r.startSec > 0 && s >= 0 && e <= (r.dur + 1)
          }

          return r.transcript.map((seg) => {
            const add = isLikelyRelative(seg) ? r.startSec : 0
            const words = Array.isArray(seg.words)
              ? seg.words
                  .filter((w) => typeof w?.startSec === 'number' && typeof w?.endSec === 'number' && typeof w?.text === 'string')
                  .map((w) => ({
                    startSec: w.startSec + add,
                    endSec: w.endSec + add,
                    text: w.text,
                  }))
              : undefined

            return {
              startSec: seg.startSec + add,
              endSec: seg.endSec + add,
              text: seg.text,
              ...(words ? { words } : {}),
            }
          })
        })

        transcript = merged
          .filter((t) => Number.isFinite(t.startSec) && Number.isFinite(t.endSec) && t.endSec > t.startSec)
          .sort((a, b) => a.startSec - b.startSec)

        if (debug && transcript.length > 0) {
          const lastEnd = transcript[transcript.length - 1].endSec
          console.log(`[transcribe] merged transcript segments=${transcript.length} lastEnd=${Math.round(lastEnd * 100) / 100}`)
        }
      }
    }

    // If this is a partial transcription request (FAST stage), store it and return.
    if (maxSecondsNum !== null) {
      // Partial audio analysis (fast stage): limit to the same maxSeconds window.
      let soundPeaks: number[] = [];
      let soundPeaksSec: number[] = [];
      let volumeSpikeSec: number[] = [];
      let silenceSec: number[] = [];
      try {
        const audioAnalysisPath = path.join(tempDir, `${projectId.slice(0, 8)}_${uniqueId}_audio_partial.json`);
        const audioAnalysisFilename = path.basename(audioAnalysisPath);

        await runFfmpeg([
          '-t', String(maxSecondsNum),
          '-i', tempFilePath,
          '-af', 'astats=metadata=1:reset=1,ametadata=print:file=' + audioAnalysisFilename + ':key=lavfi.astats.Overall.Peak_level:direct=1',
          '-f', 'null', '-',
        ], tempDir);

        const raw = fs.readFileSync(audioAnalysisPath, 'utf-8');
        const lines = raw.split('\n').filter(Boolean);
        const entries: { tSec: number; level: number }[] = lines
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
              if (Number.isNaN(frame)) return null;
              return { tSec: frame / 30, level };
            }
            return { tSec: 0, level };
          })
          .filter((e): e is { tSec: number; level: number } => e !== null);

        if (entries.length > 0) {
          const levels = entries.map((e) => e.level);
          soundPeaks = levels;
          volumeSpikeSec = entries.filter((e) => e.level > -10).map((e) => e.tSec);
          silenceSec = entries.filter((e) => e.level < -35).map((e) => e.tSec);
          const uniqueSorted = (arr: number[]) =>
            Array.from(new Set(arr.map((t) => Math.round(t * 10) / 10))).sort((a, b) => a - b);
          soundPeaksSec = uniqueSorted(volumeSpikeSec);
        }

        fs.unlink(audioAnalysisPath, () => {});
      } catch (e) {
        console.warn('Failed to parse partial audio analysis:', e);
      }

      const audioMetadataPartial = {
        soundPeaks,
        soundPeaksSec,
        volumeSpikeSec,
        silenceSec,
        emotions: {},
        processedAt: new Date().toISOString(),
        partial: true,
        maxSeconds: maxSecondsNum,
      };

      const audioProsodyPartial = buildAudioProsody({
        transcript,
        windowMaxSeconds: maxSecondsNum,
        silenceSec,
        volumeSpikeSec,
      })

      const existing = (await getDoc(projectRef)).data() as ProjectData | undefined
      const hasFullAlready = !!(existing && (existing as Record<string, unknown>).transcript && (existing as Record<string, unknown>).audioMetadata)

      await updateDoc(projectRef, {
        transcriptPartial: transcript,
        transcriptPartialMaxSeconds: maxSecondsNum,
        audioMetadataPartial,
        audioProsodyPartial,
        ...(hasFullAlready ? {} : { transcript, audioMetadata: audioMetadataPartial }),
        status: 'transcribed_partial',
        updatedAt: serverTimestamp(),
        pipelineLock: null,
        lastStep: 'transcribe',
        lastError: null,
      })

      return NextResponse.json({ success: true, transcriptPartial: transcript, audioMetadataPartial, maxSeconds: maxSecondsNum })
    }

    // 3b. Audio enrichment: emotion detection and robust audio analysis (full stage)
    await updateDoc(projectRef, { status: 'analyzing_audio' });

    // --- Robust audio analysis: volume spikes & sound effects timestamps ---
    // Use ffmpeg to generate a compact JSON with per-frame volume and silence detection
    const audioAnalysisPath = path.join(tempDir, `${projectId.slice(0, 8)}_${uniqueId}_audio.json`);
    const audioAnalysisFilename = path.basename(audioAnalysisPath);
    // We'll sample volume every 0.1s and detect spikes/silence
    await runFfmpeg([
      '-i', tempFilePath,
      '-af', 'astats=metadata=1:reset=1,ametadata=print:file=' + audioAnalysisFilename + ':key=lavfi.astats.Overall.Peak_level:direct=1',
      '-f', 'null', '-',
    ], tempDir);

    // Parse volume levels and detect spikes/silence
    let soundPeaks: number[] = [];
    let soundPeaksSec: number[] = [];
    let volumeSpikeSec: number[] = [];
    let silenceSec: number[] = [];
    try {
      const raw = fs.readFileSync(audioAnalysisPath, 'utf-8');
      const lines = raw.split('\n').filter(Boolean);
      // ffmpeg ametadata output varies by version/build. Common shapes include:
      // - frame:123 pts:... pts_time:4.920000 lavfi.astats.Overall.Peak_level=-12.3
      // - frame:123:lavfi.astats.Overall.Peak_level=-12.3
      const entries: { tSec: number; level: number }[] = lines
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
            if (Number.isNaN(frame)) return null;
            // Fallback: assume 30fps if pts_time not present
            return { tSec: frame / 30, level };
          }

          return { tSec: 0, level };
        })
        .filter((e): e is { tSec: number; level: number } => e !== null);

      if (entries.length > 0) {
        const levels = entries.map((e) => e.level);
        soundPeaks = levels;

        // Detect spikes: louder than ~-10 dBFS (tuneable)
        volumeSpikeSec = entries
          .filter((e) => e.level > -10)
          .map((e) => e.tSec);

        // Detect silence: quieter than ~-35 dBFS
        silenceSec = entries
          .filter((e) => e.level < -35)
          .map((e) => e.tSec);

        // Downstream expects seconds in soundPeaksSec.
        // Prefer actual spike timestamps; fallback to segment mapping if we got none.
        const uniqueSorted = (arr: number[]) => Array.from(new Set(arr.map((t) => Math.round(t * 10) / 10))).sort((a, b) => a - b);
        soundPeaksSec = uniqueSorted(volumeSpikeSec);

        if (soundPeaksSec.length === 0 && transcript.length > 0 && levels.length > 0) {
          const samplesPerSegment = Math.max(1, Math.floor(levels.length / transcript.length));
          const secEvents: number[] = [];
          for (let i = 0; i < transcript.length; i++) {
            const seg = transcript[i];
            const start = typeof seg?.startSec === 'number' ? seg.startSec : null;
            const end = typeof seg?.endSec === 'number' ? seg.endSec : null;
            if (start === null || end === null || end <= start) continue;
            const startIdx = i * samplesPerSegment;
            const endIdx = Math.min(levels.length, startIdx + samplesPerSegment);
            const segSlice = levels.slice(startIdx, endIdx);
            if (segSlice.some((v) => v > -12)) {
              secEvents.push((start + end) / 2);
            }
          }
          soundPeaksSec = uniqueSorted(secEvents);
        }
      }
    } catch (e) {
      console.warn('Failed to parse audio analysis:', e);
    }

    // Emotion detection: simple keyword-based heuristic from transcript
    const emotionKeywords = {
      excitement: ['wow', 'amazing', 'incredible', 'yes', 'yeah', 'awesome', 'oh my god', 'holy', 'unbelievable'],
      laughter: ['haha', 'lol', 'lmao', 'hahaha'],
      surprise: ['what', 'whoa', 'whoa', 'wait', 'no way', 'really'],
      tension: ['oh no', 'uh oh', 'oops', 'wait', 'stop'],
    };
    const emotions: { [key: string]: { startSec: number; endSec: number; emotion: string }[] } = {};
    for (const seg of transcript) {
      const text = seg.text.toLowerCase();
      for (const [emotion, keywords] of Object.entries(emotionKeywords)) {
        if (keywords.some(kw => text.includes(kw))) {
          if (!emotions[emotion]) emotions[emotion] = [];
          emotions[emotion].push({ startSec: seg.startSec, endSec: seg.endSec, emotion });
          break; // assign first matching emotion per segment
        }
      }
    }

    const audioMetadata = {
      soundPeaks,
      soundPeaksSec,
      volumeSpikeSec,
      silenceSec,
      emotions,
      processedAt: new Date().toISOString(),
    };

    const audioProsody = buildAudioProsody({
      transcript,
      windowMaxSeconds: null,
      silenceSec,
      volumeSpikeSec,
    })

    await updateDoc(projectRef, {
      transcript,
      transcriptFull: transcript,
      audioMetadata,
      audioProsody,
      status: 'transcribed',
      updatedAt: serverTimestamp(),
      pipelineLock: null,
      lastStep: 'transcribe',
      lastError: null,
    });

    // Cleanup temp files (best-effort)
    fs.unlink(audioAnalysisPath, () => {});

    return NextResponse.json({ success: true, transcript, audioMetadata, audioProsody });

  } catch (error) {
    console.error('Error in transcription API:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError);
        await updateDoc(projectRef, { status: 'transcription_failed', pipelineLock: null, updatedAt: serverTimestamp(), lastStep: 'transcribe', lastError: errorMessage });
      }
    } catch {
      // ignore
    }
    return NextResponse.json({ error: `Failed to transcribe video: ${errorMessage}` }, { status: 500 });
  }
}

function runFfmpeg(args: string[], cwd?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const ffmpegPath = path.join(process.cwd(), 'ffmpeg.exe');
    withLimiter('ffmpeg', async () => {
      const proc = spawn(ffmpegPath, args, cwd ? { cwd } : {});
      let stderr = '';
      proc.stderr.on('data', (data: Buffer) => {
        stderr += data.toString();
      });
      proc.on('close', (code: number | null) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with code ${code}: ${stderr}`));
      });
    }).catch(reject)
  });
}
