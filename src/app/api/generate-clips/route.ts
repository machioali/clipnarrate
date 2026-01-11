async function retryWithBackoff<T>(fn: () => Promise<T>, opts?: { retries?: number; baseMs?: number; factor?: number }): Promise<T> {
  const retries = opts?.retries ?? 3
  const baseMs = opts?.baseMs ?? 1000
  const factor = opts?.factor ?? 2
  let lastErr: unknown
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn()
    } catch (e) {
      lastErr = e
      if (attempt === retries - 1) break
      const delay = baseMs * Math.pow(factor, attempt)
      await new Promise((r) => setTimeout(r, delay))
    }
  }
  throw lastErr
}

import { NextResponse } from 'next/server';
import { doc, getDoc, updateDoc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { v2 as cloudinary } from 'cloudinary';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

import { novaChatCompletion } from '@/lib/novaClient'
import { getCachedVideoPath } from '@/lib/videoCache'
import { withLimiter } from '@/lib/limiters'

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME!,
  api_key: process.env.CLOUDINARY_API_KEY!,
  api_secret: process.env.CLOUDINARY_API_SECRET!,
});

type CreativeRewrite = {
  index: number;
  hooks?: string[];
  captions?: string[];
  voiceover?: string;
};

type NovaChatCompletionResponse = {
  choices: Array<{
    message: {
      content: string;
    };
  }>;
};

type FinalJudgeDecision = {
  index: number
  keep: boolean
  finalScore: number
  hookScore: number
  startSec?: number
  endSec?: number
  note?: string
}

function getVideoDurationSec(projectData: Record<string, unknown>): number {
  const d = projectData.duration
  if (typeof d === 'number' && Number.isFinite(d) && d > 0) return d
  const vm = projectData.videoMetadata
  if (vm && typeof vm === 'object') {
    const vmo = vm as Record<string, unknown>
    const d2 = vmo.durationSec ?? vmo.duration
    if (typeof d2 === 'number' && Number.isFinite(d2) && d2 > 0) return d2
  }
  return 0
}

type CloudinaryUploadResult = {
  secure_url: string;
  public_id: string;
};

function extractCloudinaryUploadFields(uploadResult: unknown): { videoUrl: string; publicId: string } {
  const r = (uploadResult ?? {}) as Record<string, unknown>
  const secureUrl = (
    (typeof r.secure_url === 'string' && r.secure_url) ||
    (typeof r.secureUrl === 'string' && r.secureUrl) ||
    (typeof r.url === 'string' && r.url) ||
    ''
  )
  const publicId = (
    (typeof r.public_id === 'string' && r.public_id) ||
    (typeof r.publicId === 'string' && r.publicId) ||
    ''
  )

  return { videoUrl: secureUrl, publicId }
}

type SelectedClip = {
  startSec: number;
  endSec: number;
  finalScore?: number;
  reason?: string;
  enhancements?: {
    voiceover?: string;
    captions?: string[];
    effects?: string[];
    sound?: string;
  };
  creative?: unknown;
};

function getMinClipSeconds(): number {
  const n = Number(process.env.MIN_CLIP_SECONDS ?? 30)
  return Number.isFinite(n) && n > 0 ? n : 30
}

function clampClipsToDuration(clips: SelectedClip[], videoDurationSec: number, minSec: number): SelectedClip[] {
  if (!Array.isArray(clips) || clips.length === 0) return clips
  if (!Number.isFinite(videoDurationSec) || videoDurationSec <= 0) return clips

  const clamp = (v: number) => Math.max(0, Math.min(videoDurationSec, v))

  return clips.map((c) => {
    const start = typeof c.startSec === 'number' ? c.startSec : 0
    const end = typeof c.endSec === 'number' ? c.endSec : start
    const dur = Math.max(0, end - start)
    if (dur >= minSec) {
      return { ...c, startSec: clamp(start), endSec: clamp(end) }
    }

    let newStart = start
    let newEnd = start + minSec
    if (newEnd > videoDurationSec) {
      newEnd = videoDurationSec
      newStart = Math.max(0, newEnd - minSec)
    }
    newStart = clamp(newStart)
    newEnd = clamp(newEnd)
    if (newEnd <= newStart) {
      newStart = 0
      newEnd = clamp(Math.max(end, Math.min(videoDurationSec, minSec)))
    }
    return { ...c, startSec: newStart, endSec: newEnd }
  })
}

type ProjectData = {
  structuredClips?: unknown;
  prompt?: unknown;
  videoUrl?: unknown;
  novaVideoInsights?: unknown;
  status?: unknown;
  clips?: unknown;
  pipelineLock?: unknown;
  stepAttempts?: unknown;
};

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .map((v) => stripUndefinedDeep(v))
      .filter((v) => v !== undefined) as unknown as T
  }

  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue
      const cleaned = stripUndefinedDeep(v)
      if (cleaned === undefined) continue
      out[k] = cleaned
    }
    return out as T
  }

  return value
}

async function callNovaForJson(prompt: string): Promise<NovaChatCompletionResponse> {
  const content = await novaChatCompletion({
    messages: [{ role: 'user', content: prompt }],
  })
  const cleanedContent = content
  return {
    choices: [{ message: { content: cleanedContent } }],
  }
}

export async function POST(request: Request) {
  let projectIdForError: string | null = null;
  try {
    const body = await request.json();
    const { projectId } = body;

    projectIdForError = typeof projectId === 'string' ? projectId : null;

    if (!projectId) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 });
    }

    // 1. Fetch project data from Firestore
    const projectRef = doc(db, 'editorProjects', projectId);
    const projectSnap = await getDoc(projectRef);

    if (!projectSnap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const projectData = projectSnap.data() as ProjectData;
    const structuredClips = projectData.structuredClips;
    const prompt = projectData.prompt;
    const videoUrl = projectData.videoUrl;
    const novaVideoInsightsClips = (() => {
      const nvi = projectData.novaVideoInsights;
      if (!nvi || typeof nvi !== 'object') return null;
      const clips = (nvi as Record<string, unknown>).clips;
      return Array.isArray(clips) ? clips : null;
    })();

    // Load transcript for captioning
    const transcriptSegments = (() => {
      const tAny = (projectData as Record<string, unknown>).transcriptFull || (projectData as Record<string, unknown>).transcript
      return Array.isArray(tAny) ? (tAny as Array<Record<string, unknown>>).filter((s) =>
        typeof (s as Record<string, unknown>).startSec === 'number' && typeof (s as Record<string, unknown>).endSec === 'number' && typeof (s as Record<string, unknown>).text === 'string'
      ) : []
    })()

    const existingStatus = typeof projectData.status === 'string' ? projectData.status : undefined;
    const existingClips = Array.isArray(projectData.clips) ? projectData.clips : undefined;
    if (existingStatus === 'clips_rendered' && Array.isArray(existingClips) && existingClips.length > 0) {
      return NextResponse.json({ success: true, clips: existingClips });
    }

    const runId = crypto.randomUUID();
    const lockKey = 'generate_clips';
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
      if (data?.status === 'clips_rendered' && Array.isArray(data?.clips) && data.clips.length > 0) {
        return { ok: false, alreadyDone: true, clips: data.clips } as const;
      }

      if (data?.status === 'generating_clips' || data?.status === 'rendering_clips') {
        const lock =
          data?.pipelineLock && typeof data.pipelineLock === 'object'
            ? (data.pipelineLock as Record<string, unknown>)
            : null;
        const activeRunId = lock?.runId;
        const activeLockKey = lock?.key;
        const lockUntilMs = lock?.untilMs;
        if (activeLockKey === lockKey && typeof lockUntilMs === 'number' && lockUntilMs > nowMs) {
          return { ok: false, busy: true, activeRunId } as const;
        }
      }

      const untilMs = nowMs + lockTtlMs;
      tx.update(projectRef, {
        pipelineLock: { key: lockKey, runId, untilMs },
        status: 'generating_clips',
        stepAttempts: { ...(data?.stepAttempts ?? {}), [lockKey]: attempts + 1 },
        lastStep: 'generate-clips',
        updatedAt: serverTimestamp(),
      });
      return { ok: true } as const;
    });

    if ('alreadyDone' in lockResult && lockResult.alreadyDone) {
      return NextResponse.json({ success: true, clips: lockResult.clips });
    }

    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, status: 'generating_clips', runId: lockResult.activeRunId ?? null });
    }

    if ('blocked' in lockResult && lockResult.blocked) {
      await updateDoc(projectRef, {
        status: 'clips_failed',
        pipelineLock: null,
        updatedAt: serverTimestamp(),
        lastStep: 'generate-clips',
        lastError: `generate-clips exceeded max attempts (${lockResult.attempts})`,
      });
      return NextResponse.json({ error: 'generate-clips exceeded max attempts' }, { status: 429 });
    }

    if (!structuredClips || typeof prompt !== 'string' || typeof videoUrl !== 'string') {
      return NextResponse.json({ error: 'Structured clips, prompt, and videoUrl are required for clip generation' }, { status: 400 });
    }

    const maxCandidatesForAi = Number(process.env.MAX_CANDIDATES_FOR_AI ?? 24)
    const rankedStructuredClips = (() => {
      const clipsArr = Array.isArray(structuredClips) ? (structuredClips as Array<Record<string, unknown>>) : []
      const scored = clipsArr
        .map((c) => {
          const transcript = typeof c.transcriptSnippet === 'string' ? c.transcriptSnippet : ''
          const transcriptTrimmed = transcript.trim()
          const firstChars = transcriptTrimmed.slice(0, 48)
          const looksLikeHook = /\?|\!|no way|wait|what|bro|chat|i can\'t believe|did you|this is|watch this/i.test(firstChars)
          const signals = c.signals && typeof c.signals === 'object' ? (c.signals as Record<string, unknown>) : null
          const sceneChange = Boolean(signals?.sceneChange)
          const emotion = typeof signals?.emotion === 'string' ? signals.emotion : null
          const emotionBoost = emotion ? 8 : 0

          const motionStats = c.motionStats && typeof c.motionStats === 'object' ? (c.motionStats as Record<string, unknown>) : null
          const motionMax = typeof motionStats?.max === 'number' ? motionStats.max : 0
          const motionAvg = typeof motionStats?.avg === 'number' ? motionStats.avg : 0

          const audioStats = c.audioStats && typeof c.audioStats === 'object' ? (c.audioStats as Record<string, unknown>) : null
          const peakCount = typeof audioStats?.peakCount === 'number' ? audioStats.peakCount : 0

          const preliminaryScore = typeof c.preliminaryScore === 'number' ? c.preliminaryScore : 0
          const durationSec =
            typeof c.startSec === 'number' && typeof c.endSec === 'number' ? Math.max(0, c.endSec - c.startSec) : 0
          const durationPenalty = durationSec > 0 && durationSec < 6 ? 10 : 0

          const hookScore = looksLikeHook ? 25 : 0
          const sceneScore = sceneChange ? 10 : 0
          const motionScore = Math.min(20, Math.round(motionMax * 40 + motionAvg * 20))
          const audioScore = Math.min(12, peakCount > 0 ? 12 : 0)

          const total = preliminaryScore + hookScore + sceneScore + emotionBoost + motionScore + audioScore - durationPenalty
          return { c, total }
        })
        .sort((a, b) => b.total - a.total)
        .slice(0, Math.max(8, maxCandidatesForAi))
        .map((x) => x.c)

      return scored
    })()

    const structuredClipsForAi = rankedStructuredClips

    // 2. Construct the AI prompt using structured clips and user prompt
    console.log('Structured clips being sent:', JSON.stringify(structuredClipsForAi, null, 2));
    
    const minClipSeconds = getMinClipSeconds()
    const targetClipCount = Number(process.env.TARGET_CLIP_COUNT ?? Math.min(10, Math.max(4, Number(process.env.MAX_FINAL_CLIPS ?? 8))))

    const masterPrompt = `
You are an expert short-form video editor specialized in TikTok/Reels (Opus-style) viral clips.

Critical rule: you have ~2 seconds to stop the scroll. Every selected clip MUST start with a hook.

Hook requirements for the first ~2 seconds:
- A surprising claim, question, conflict, punchline, or curiosity gap.
- No slow intros, no "so today...", no greetings.
- If there is no spoken hook (common in stream clips), you MUST create a synthetic hook using captions/voiceover/SFX in the first 2 seconds.
- If the candidate clip starts too early/late, adjust startSec so the first words or first reaction moment is the hook.

Pacing requirements:
- Each selected clip MUST be at least ${minClipSeconds}s long.
- No dead air.
- Avoid cutting mid-sentence.

Scoring rubric (finalScore 0-100):
- Hook strength in first 2s (0-40)
- Payoff/turn/reveal (0-20)
- Emotion/energy (0-15)
- Novelty/weirdness (0-15)
- Clarity/context without explanation (0-10)

User's style instructions: "${prompt}"

Here are the structured candidate clips (pre-ranked for scroll-stopping potential):
${JSON.stringify(structuredClipsForAi, null, 2)}

Selection requirements:
- Return between ${Math.max(2, Math.floor(targetClipCount / 2))} and ${targetClipCount} clips.
- If there are fewer valid moments, return as many as possible, but never return an empty array.

For each clip you select, output a JSON object with:
- startSec (number): refined start time in seconds (optimize for hook at second 0)
- endSec (number): refined end time in seconds
- finalScore (0-100): viral score based on rubric
- reason (string): mention the hook and the payoff
- enhancements (object): suggest up to 3 of:
    - voiceover (string): a cold-open hook line (can be synthetic) then the rest (first sentence must hook)
    - captions (string[]): captions[0] MUST be the hook (max 6 words per line). If the spoken words aren't a hook, captions[0] must create one.
    - effects (string[]): 1-3 pattern interrupts (e.g., "hard cut", "zoom punch", "subtitle pop", "b-roll smash cut")
    - sound (string): sound cue

IMPORTANT: Return ONLY a valid JSON array. Do not include markdown, explanations, or extra text.
`;

    // 3. Call Nova (selector/scorer)
    const enableNovaVideoSlice = process.env.ENABLE_NOVA_VIDEO_SLICE === '1';
    const targetMinClipSec = Number(process.env.TARGET_MIN_CLIP_SEC ?? 8);
    const targetMaxClipSec = Number(process.env.TARGET_MAX_CLIP_SEC ?? 18);

    const selectorStartedAt = Date.now();
    const usedVideoUrlHint = enableNovaVideoSlice && typeof videoUrl === 'string' && videoUrl.length > 0
    let data: NovaChatCompletionResponse;
    if (usedVideoUrlHint) {
      const videoPrompt = `
You are an expert short-form video editor specialized in TikTok/Reels (Opus-style) viral clips.

Critical rule: you have ~2 seconds to stop the scroll. Every selected clip MUST start with a hook.

User's style instructions: "${prompt}"

Hard constraints:
- Prefer clip durations between ${targetMinClipSec}s and ${targetMaxClipSec}s.
- Avoid 3-6s micro-clips unless the moment is extremely strong.
- Avoid overly long clips.
- Each selected clip MUST be at least ${minClipSeconds}s long.
- Do not cut mid-sentence.

Selection requirements:
- Return between ${Math.max(2, Math.floor(targetClipCount / 2))} and ${targetClipCount} clips.
- Choose clips with a strong hook in the first 2s (surprise/question/conflict/punchline).
- If there's no spoken hook (common in stream clips), you MUST create a synthetic hook using captions/voiceover/SFX in the first 2 seconds.
- Adjust startSec so the first words OR first reaction moment is the hook.
- Avoid slow context. The clip must be understandable immediately.

Candidate clip hints (pre-ranked for scroll-stopping potential):
${JSON.stringify(structuredClipsForAi, null, 2)}

Optional Nova video insight hints (if available):
${novaVideoInsightsClips ? JSON.stringify(novaVideoInsightsClips, null, 2) : 'null'}

Output ONLY a valid JSON array, each item:
- startSec (number)
- endSec (number)
- finalScore (0-100)
- reason (string) (mention hook + payoff)
- enhancements (object) with optional: voiceover (string), captions (string[]), effects (string[]), sound (string)
`;

      data = await callNovaForJson(`${videoPrompt}\n\nVideo URL: ${videoUrl}`)
    } else {
      data = await callNovaForJson(masterPrompt)
    }
    const selectorLatencyMs = Date.now() - selectorStartedAt;
    const clipsJson = data.choices[0].message.content;
    
    // Log the raw response for debugging
    console.log('Nova raw response:', clipsJson);
    
    // Use the robust function to extract and parse JSON
    const scoredClipsRaw = extractJsonFromString(clipsJson);
    const scoredClips: SelectedClip[] = Array.isArray(scoredClipsRaw)
      ? (scoredClipsRaw as SelectedClip[])
      : [];

    if (scoredClips.length === 0) {
      const retryPrompt = `
You MUST return a non-empty JSON array of clip objects.

Return between ${Math.max(2, Math.floor(targetClipCount / 2))} and ${targetClipCount} clips. Never return an empty array.

Each selected clip MUST be at least ${minClipSeconds}s long.

Each item MUST include:
- startSec (number)
- endSec (number)
- finalScore (0-100)
- reason (string)
- enhancements (object)

Use these candidate clips as hints (choose the best ranges):
${JSON.stringify(structuredClips, null, 2)}

User style instructions: "${prompt}"

Output ONLY JSON array.
`;

      const retryData = await callNovaForJson(retryPrompt)
      const retryJson = retryData.choices[0].message.content
      const retryRaw = extractJsonFromString(retryJson)
      const retryClips: SelectedClip[] = Array.isArray(retryRaw) ? (retryRaw as SelectedClip[]) : []

      if (retryClips.length === 0) {
        await updateDoc(projectRef, {
          status: 'clips_failed',
          updatedAt: serverTimestamp(),
          pipelineLock: null,
          lastStep: 'generate-clips',
          lastError: 'Nova returned an empty clip list',
        })
        return NextResponse.json(
          {
            success: false,
            error: 'Nova returned an empty clip list',
          },
          { status: 502 },
        )
      }

      scoredClips.splice(0, scoredClips.length, ...retryClips)
    }

    // Enforce minimum duration and prefer returning a useful number of clips.
    const videoDurationSec = getVideoDurationSec(projectData as unknown as Record<string, unknown>)
    if (videoDurationSec > 0) {
      const normalized = clampClipsToDuration(scoredClips, videoDurationSec, minClipSeconds)
      scoredClips.splice(0, scoredClips.length, ...normalized)
    }

    // Encourage "more than 1-2" outputs: cap to target count, but don't reduce if it's already small.
    if (Number.isFinite(targetClipCount) && targetClipCount > 0 && scoredClips.length > targetClipCount) {
      scoredClips.sort((a, b) => (Number(b.finalScore ?? 0) - Number(a.finalScore ?? 0)))
      scoredClips.splice(targetClipCount)
    }

    // 3a. Ruthless final judge + hook filter (Nova)
    const enableFinalJudge = process.env.ENABLE_FINAL_JUDGE !== '0'
    const maxFinalClips = Number(process.env.MAX_FINAL_CLIPS ?? 8)
    const minFinalScore = Number(process.env.MIN_FINAL_SCORE ?? 70)
    let judgeLatencyMs: number | null = null
    let judgeError: string | null = null

    if (enableFinalJudge && scoredClips.length > 0) {
      try {
        const judgePrompt = `
You are an elite short-form editor-in-chief.

Goal: be ruthless. Only keep clips that are TikTok/Reels worthy.

You MUST prioritize hook strength in the first 2 seconds.

If a clip has no spoken hook, you may still keep it ONLY if a synthetic hook caption/voiceover can make it scroll-stopping.

Input includes:
- User style instructions
- Candidate hints (pre-ranked)
- Proposed clips (from the selector)

Return ONLY valid JSON array of decisions. No markdown.

For each decision output:
- index (number) // index into Proposed clips array
- keep (boolean)
- finalScore (0-100)
- hookScore (0-1)
- startSec (number, optional) // if you suggest a better start
- endSec (number, optional)
- note (string, optional)

Rules:
- Keep at most ${maxFinalClips} clips.
- Prefer clips with finalScore >= ${minFinalScore}.
- If you keep fewer than 3 clips, relax slightly and keep the best 3.

User style instructions: "${prompt}"

Candidate hints (pre-ranked):
${JSON.stringify(structuredClipsForAi, null, 2)}

Proposed clips:
${JSON.stringify(scoredClips, null, 2)}
`

        const startedAt = Date.now()
        const judgeJson = await novaChatCompletion({
          messages: [{ role: 'user', content: judgePrompt }],
        })
        judgeLatencyMs = Date.now() - startedAt

        const decisionsRaw = extractJsonFromString(judgeJson)
        const decisions: FinalJudgeDecision[] = Array.isArray(decisionsRaw) ? (decisionsRaw as FinalJudgeDecision[]) : []

        const byIndex = new Map<number, FinalJudgeDecision>()
        for (const d of decisions) {
          if (typeof d?.index === 'number') byIndex.set(d.index, d)
        }

        const judged = scoredClips
          .map((clip, index) => {
            const d = byIndex.get(index)
            const keep = Boolean(d?.keep)
            const finalScore = typeof d?.finalScore === 'number' ? d.finalScore : (typeof clip.finalScore === 'number' ? clip.finalScore : 0)
            const hookScore = typeof d?.hookScore === 'number' ? d.hookScore : 0
            const startSec = typeof d?.startSec === 'number' ? d.startSec : clip.startSec
            const endSec = typeof d?.endSec === 'number' ? d.endSec : clip.endSec
            return {
              clip: { ...clip, startSec, endSec, finalScore, hookScore, judgeNote: typeof d?.note === 'string' ? d.note : null },
              keep,
              finalScore,
            }
          })
          .sort((a, b) => b.finalScore - a.finalScore)

        let filtered = judged.filter((x) => x.keep && x.finalScore >= minFinalScore)
        const minKeep = Math.max(1, Math.min(judged.length, Number.isFinite(targetClipCount) ? targetClipCount : 3))
        if (filtered.length < minKeep) {
          filtered = judged.slice(0, minKeep)
        }
        filtered = filtered.slice(0, Math.max(1, maxFinalClips))

        scoredClips.splice(0, scoredClips.length, ...filtered.map((x) => x.clip))
      } catch (e) {
        judgeError = e instanceof Error ? e.message : String(e)
      }
    }

    // 3b. Optional creative language layer (Nova)
    const enableNovaCreative = process.env.ENABLE_NOVA_CREATIVE === '1' || process.env.ENABLE_OSS_CREATIVE === '1'
    const creativeModel = 'nova-2-lite-v1'
    let creativeLatencyMs: number | null = null
    let creativeError: string | null = null

    if (enableNovaCreative && scoredClips.length > 0) {
      try {
        const creativeInput = scoredClips.slice(0, 10).map((c: unknown, index: number) => {
          const clip = c as { startSec?: unknown; endSec?: unknown; finalScore?: unknown; reason?: unknown }
          const transcriptSnippet =
            (Array.isArray(structuredClips) ? (structuredClips as Array<Record<string, unknown>>)[index]?.transcriptSnippet : undefined) ??
            (Array.isArray(structuredClips) ? (structuredClips as Array<Record<string, unknown>>)[0]?.transcriptSnippet : undefined) ??
            ''
          return {
            index,
            startSec: clip.startSec,
            endSec: clip.endSec,
            finalScore: clip.finalScore,
            reason: clip.reason,
            transcriptSnippet,
            userStyle: prompt,
          }
        })

        const creativePrompt = `
You are a world-class TikTok/Reels copywriter.

Goal: stop the scroll in the first 2 seconds.

Return ONLY valid JSON array. No markdown.

For each item output:
- index (number)
- hooks (string[3])  // 3 alternative cold-open hooks (max 8 words)
- captions (string[3]) // captions[0] MUST be a hook (max 6 words)
- voiceover (string) // first sentence MUST be a hook within 2 seconds

Rules:
- No emojis.
- Use simple words.
- Add a curiosity gap.
- If the clip starts with a reaction/silence, write a synthetic hook that matches what's about to happen.
- If the clip is dialogue, mirror the vibe but make it punchier.

Input:
${JSON.stringify(creativeInput, null, 2)}
`

        const startedAt = Date.now()
        const creativeJson = await retryWithBackoff(() => novaChatCompletion({
          messages: [{ role: 'user', content: creativePrompt }],
        }), { retries: 3, baseMs: 1000, factor: 2 })
        creativeLatencyMs = Date.now() - startedAt

        const rewritesRaw = extractJsonFromString(creativeJson)
        const rewrites: CreativeRewrite[] = Array.isArray(rewritesRaw) ? (rewritesRaw as CreativeRewrite[]) : []
        const byIndex = new Map<number, CreativeRewrite>()
        for (const r of rewrites) {
          if (typeof r?.index === 'number') byIndex.set(r.index, r)
        }

        for (let i = 0; i < scoredClips.length; i++) {
          const r = byIndex.get(i)
          if (!r) continue
          const clip = scoredClips[i]
          if (!clip) continue

          clip.creative = {
            hooks: Array.isArray(r.hooks) ? r.hooks : null,
            captions: Array.isArray(r.captions) ? r.captions : null,
            voiceover: typeof r.voiceover === 'string' ? r.voiceover : null,
            model: creativeModel,
          }

          if (clip.enhancements?.voiceover && typeof r.voiceover === 'string') {
            clip.enhancements.voiceover = r.voiceover
          }
          if (Array.isArray(r.captions) && clip.enhancements) {
            clip.enhancements.captions = r.captions
          }
        }
      } catch (e) {
        creativeError = e instanceof Error ? e.message : String(e)
      }
    }

    // Store model observability on the project (best-effort)
    try {
      await updateDoc(projectRef, stripUndefinedDeep({
        modelUsage: {
          selector: { model: 'nova-2-lite-v1', latencyMs: selectorLatencyMs, usedVideoInput: usedVideoUrlHint },
          judge: enableFinalJudge ? { model: 'nova-2-lite-v1', latencyMs: judgeLatencyMs, error: judgeError ?? null } : null,
          creative: enableNovaCreative ? { model: creativeModel, latencyMs: creativeLatencyMs, error: creativeError ?? null } : null,
        },
        lastStep: 'generate-clips',
        updatedAt: serverTimestamp(),
      }));
    } catch {
      // ignore
    }

    // 4. Render video clips using ffmpeg
    await updateDoc(projectRef, { status: 'rendering_clips', lastStep: 'generate-clips', updatedAt: serverTimestamp() });

    // Download video once (cached across steps)
    const runTag = runId.slice(0, 8);
    const { videoPath: sourceVideoPath } = await getCachedVideoPath({ projectId, videoUrl });

    const workDir = path.join(process.cwd(), '.cache', 'clipnarrate', 'projects', projectId, 'clips')
    await fs.promises.mkdir(workDir, { recursive: true })

    // Helper: resolve ffmpeg path and run command safely
    function resolveFfmpegPath(): string {
      const envPath = process.env.FFMPEG_PATH
      if (envPath && envPath.length > 0) return envPath
      const binPath = path.join(process.cwd(), 'bin', 'ffmpeg.exe')
      if (fs.existsSync(binPath)) return binPath
      const rootExe = path.join(process.cwd(), 'ffmpeg.exe')
      if (fs.existsSync(rootExe)) return rootExe
      // Fallback to system ffmpeg (must be on PATH)
      return 'ffmpeg'
    }

    // Helper: run ffmpeg and return a Promise; handle spawn errors to avoid hangs
    function runFfmpeg(args: string[]): Promise<void> {
      return new Promise((resolve, reject) => {
        withLimiter('ffmpeg', async () => {
          const ffmpegPath = resolveFfmpegPath();
          let stderr = '';
          let resolved = false
          const safeResolve = () => { if (!resolved) { resolved = true; resolve(); } }
          const safeReject = (err: unknown) => { if (!resolved) { resolved = true; reject(err); } }
          try {
            const proc = spawn(ffmpegPath, args);
            proc.on('error', (err) => {
              safeReject(new Error(`failed to spawn ffmpeg at '${ffmpegPath}': ${err instanceof Error ? err.message : String(err)}`))
            })
            proc.stderr.on('data', (data) => { stderr += data; });
            proc.on('close', (code) => {
              if (code === 0) safeResolve();
              else safeReject(new Error(`ffmpeg exited with code ${code}: ${stderr}`));
            });
          } catch (e) {
            safeReject(e)
          }
        }).catch((e) => reject(e))
      });
    }

    // Render each clip (fail-soft: a single clip failure shouldn't fail the project)
    const forceVertical916 = process.env.FORCE_VERTICAL_916 === '1'
    const verticalWidth = Number(process.env.VERTICAL_WIDTH ?? 1080)
    const verticalHeight = Number(process.env.VERTICAL_HEIGHT ?? 1920)
    const verticalFilter = `scale=${verticalWidth}:${verticalHeight}:force_original_aspect_ratio=increase,crop=${verticalWidth}:${verticalHeight}`

    const renderedClips: unknown[] = [];
    const clipErrors: { index: number; step: string; message: string }[] = [];
    for (let i = 0; i < scoredClips.length; i++) {
      const clip = scoredClips[i];
      const outputPath = path.join(workDir, `${projectId}_clip_${runTag}_${i}.mp4`);
      const duration = clip.endSec - clip.startSec;
      try {
        const ffmpegArgs = [
          '-i', sourceVideoPath,
          '-ss', clip.startSec.toString(),
          '-t', duration.toString(),
        ]

        if (forceVertical916) {
          ffmpegArgs.push('-vf', verticalFilter)
        }

        ffmpegArgs.push(
          '-c:v', 'libx264',
          '-preset', 'fast',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-movflags', '+faststart',
          '-y',
          outputPath,
        )

        await runFfmpeg(ffmpegArgs);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        clipErrors.push({ index: i, step: 'ffmpeg_render', message: msg });
        continue;
      }

      // 4b. Generate voiceover if suggested
      let voiceoverPath: string | null = null;
      const elevenApiKey = process.env.ELEVENLABS_API_KEY;
      const ttsEnabled = Boolean(elevenApiKey) && process.env.DISABLE_ELEVENLABS_TTS !== '1';
      if (ttsEnabled && clip.enhancements?.voiceover) {
        try {
          voiceoverPath = await generateElevenLabsVoiceover(clip.enhancements.voiceover, i, workDir);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          clipErrors.push({ index: i, step: 'tts', message: `non-fatal: ${msg}` });
        }
      }

      // 4c. Merge voiceover with clip audio if present
      let finalOutputPath = outputPath;
      if (voiceoverPath) {
        finalOutputPath = path.join(workDir, `${projectId}_clip_${runTag}_${i}_with_voiceover.mp4`);
        try {
          await runFfmpeg([
            '-i', outputPath,
            '-i', voiceoverPath,
            '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=shortest:weights=0.7 0.3[a]',
            '-c:v', 'copy',
            '-c:a', 'aac',
            '-map', '0:v:0',
            '-map', '[a]',
            '-movflags', '+faststart',
            '-y',
            finalOutputPath,
          ]);
          fs.unlink(outputPath, () => {});
          fs.unlink(voiceoverPath, () => {});
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          clipErrors.push({ index: i, step: 'ffmpeg_mix', message: msg });
          // Keep original clip if mixing failed
          finalOutputPath = outputPath;
          fs.unlink(voiceoverPath, () => {});
        }
      }

      // 4d. Build captions (SRT + ASS) for this clip from transcript with optional hook at the top
      let captionsUrl: string | null = null;
      try {
        const segs = transcriptSegments.filter((s) => {
          const ss = (s as Record<string, unknown>).startSec as number
          const ee = (s as Record<string, unknown>).endSec as number
          return ee > clip.startSec && ss < clip.endSec
        })

        const rel = segs.map((s) => {
          const ss = Math.max(clip.startSec, (s as Record<string, unknown>).startSec as number) - clip.startSec
          const ee = Math.min(clip.endSec, (s as Record<string, unknown>).endSec as number) - clip.startSec
          const tx = ((s as Record<string, unknown>).text as string) || ''
          return { start: Math.max(0, ss), end: Math.max(0.01, ee), text: tx.trim() }
        }).filter((x) => x.end > x.start && x.text.length > 0)

        // Inject a hook line as the first caption if available
        const hook = (() => {
          const c = clip as unknown as { enhancements?: { captions?: string[] } ; creative?: { captions?: string[]; hooks?: string[] } }
          return (c.enhancements?.captions?.[0]) || (c.creative && Array.isArray((c.creative as any).captions) && (c.creative as any).captions[0]) || (c.creative && Array.isArray((c.creative as any).hooks) && (c.creative as any).hooks[0]) || ''
        })()
        const entries: { start: number; end: number; text: string }[] = []
        if (hook && hook.trim().length > 0) {
          const hookDur = Math.min(2.2, Math.max(1.2, (rel[0]?.start ?? 0.0) + 1.2))
          entries.push({ start: 0, end: hookDur, text: hook.trim() })
        }
        entries.push(...rel)

        function toSrtTime(sec: number): string {
          const ms = Math.max(0, Math.round(sec * 1000))
          const h = Math.floor(ms / 3600000)
          const m = Math.floor((ms % 3600000) / 60000)
          const s = Math.floor((ms % 60000) / 1000)
          const mi = ms % 1000
          const pad = (n: number, w: number) => String(n).padStart(w, '0')
          return `${pad(h,2)}:${pad(m,2)}:${pad(s,2)},${pad(mi,3)}`
        }

        const srtLines: string[] = []
        entries.forEach((e, idx) => {
          srtLines.push(String(idx + 1))
          srtLines.push(`${toSrtTime(e.start)} --> ${toSrtTime(e.end)}`)
          srtLines.push(e.text)
          srtLines.push('')
        })

        const srtContent = srtLines.join('\n')
        const srtFilename = `${projectId}_clip_${runTag}_${i}.srt`
        const srtPath = path.join(workDir, srtFilename)
        // Build WebVTT for HTML5 <track>
        const vttLines: string[] = ['WEBVTT', '']
        entries.forEach((e) => {
          const toVttTime = (sec: number) => {
            const ms = Math.max(0, Math.round(sec * 1000))
            const h = Math.floor(ms / 3600000)
            const m = Math.floor((ms % 3600000) / 60000)
            const s = Math.floor((ms % 60000) / 1000)
            const mi = ms % 1000
            const pad = (n: number, w = 2) => String(n).padStart(w, '0')
            return `${pad(h)}:${pad(m)}:${pad(s)}.${String(mi).padStart(3, '0')}`
          }
          vttLines.push(`${toVttTime(e.start)} --> ${toVttTime(e.end)}`)
          vttLines.push(e.text)
          vttLines.push('')
        })
        const vttContent = vttLines.join('\n')
        const vttFilename = `${projectId}_clip_${runTag}_${i}.vtt`
        const vttPath = path.join(workDir, vttFilename)
        await fs.promises.writeFile(srtPath, srtContent, 'utf-8')
        await fs.promises.writeFile(vttPath, vttContent, 'utf-8')
        // Prefer VTT for browser tracks; SRT kept for download/compat
        captionsUrl = `/api/clip-file?projectId=${encodeURIComponent(projectId)}&file=${encodeURIComponent(vttFilename)}`

        // Build ASS subtitles with bold high-contrast style and hook emphasis
        function toAssTime(sec: number): string {
          const cs = Math.max(0, Math.round(sec * 100))
          const h = Math.floor(cs / 360000)
          const m = Math.floor((cs % 360000) / 6000)
          const s = Math.floor((cs % 6000) / 100)
          const c = cs % 100
          const pad2 = (n: number) => String(n).padStart(2, '0')
          const pad2c = (n: number) => String(n).padStart(2, '0')
          return `${h}:${pad2(m)}:${pad2(s)}.${pad2c(c)}`
        }

        const assHeader = [
          '[Script Info]',
          'ScriptType: v4.00+',
          'WrapStyle: 2',
          'ScaledBorderAndShadow: yes',
          'YCbCr Matrix: TV.601',
          '',
          '[V4+ Styles]',
          'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
          // PrimaryColour &H00BBGGRR, BackColour alpha in high byte (&HAA000000). Using semi-transparent dark box.
          'Style: Default,Arial,42,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,3,4,0,2,60,60,80,0',
          'Style: Hook,Arial,44,&H0000FFFF,&H0000FFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,3,5,0,2,60,60,80,0',
          '',
          '[Events]',
          'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
        ]

        const assEvents: string[] = []
        entries.forEach((e, idx) => {
          const start = toAssTime(e.start)
          const end = toAssTime(e.end)
          const style = idx === 0 && hook ? 'Hook' : 'Default'
          // Escape commas by replacing with \N (line break) if present to avoid format clash
          const text = (e.text || '').replace(/,/g, ';')
          assEvents.push(`Dialogue: 0,${start},${end},${style},,0,0,0,,${text}`)
        })

        const assContent = assHeader.concat(assEvents).join('\n')
        const assFilename = `${projectId}_clip_${runTag}_${i}.ass`
        const assPath = path.join(workDir, assFilename)
        await fs.promises.writeFile(assPath, assContent, 'utf-8')

        // Optional burn-in
        const burn = process.env.BURNIN_CAPTIONS === '1'
        if (burn) {
          const burnedPath = path.join(workDir, `${projectId}_clip_${runTag}_${i}_sub.mp4`)
          try {
            const vfArgs: string[] = []
            // If original was scaled vertical, chain scaling with ASS subtitles
            const subFilter = `subtitles=${assPath.replace(/\\/g, '/').replace(/:/g, '\\:')}`
            if (forceVertical916) {
              vfArgs.push('-vf', `${verticalFilter},${subFilter}`)
            } else {
              vfArgs.push('-vf', subFilter)
            }
            await runFfmpeg([
              '-i', finalOutputPath,
              ...vfArgs,
              '-c:v', 'libx264',
              '-pix_fmt', 'yuv420p',
              '-profile:v', 'high',
              '-level', '4.1',
              '-c:a', 'aac',
              '-movflags', '+faststart',
              '-y',
              burnedPath,
            ])
            finalOutputPath = burnedPath
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e)
            clipErrors.push({ index: i, step: 'ffmpeg_burnin_subs', message: msg })
          }
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        clipErrors.push({ index: i, step: 'captions_build', message: msg })
      }

      // Final sanitize/remux to a browser-safe MP4 (helps with playback and Cloudinary acceptance)
      try {
        const sanitizedPath = path.join(workDir, `${projectId}_clip_${runTag}_${i}_san.mp4`)
        await runFfmpeg([
          '-i', finalOutputPath,
          '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p',
          '-profile:v', 'high',
          '-level', '4.1',
          '-c:a', 'aac',
          '-movflags', '+faststart',
          '-y',
          sanitizedPath,
        ])
        finalOutputPath = sanitizedPath
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        clipErrors.push({ index: i, step: 'ffmpeg_sanitize', message: `non-fatal: ${msg}` })
      }

      // Upload to Cloudinary
      try {
        const st = await fs.promises.stat(finalOutputPath)
        if (!st.isFile() || st.size <= 0) {
          throw new Error(`Clip file missing or empty: ${finalOutputPath}`)
        }

        // Quick container sanity check (helps debug Cloudinary "Invalid video file")
        try {
          const fh = await fs.promises.open(finalOutputPath, 'r')
          const buf = Buffer.alloc(16)
          await fh.read(buf, 0, buf.length, 0)
          await fh.close()
          const sig = buf.toString('ascii')
          if (!sig.includes('ftyp')) {
            throw new Error(`Rendered clip does not look like an MP4 (missing ftyp signature): ${finalOutputPath}`)
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e)
          throw new Error(msg)
        }

        const uploadResult = await withLimiter('upload', async () => {
          return await new Promise((resolve, reject) => {
            type CloudinaryUploadStream = { destroy?: () => void }
            let uploadStream: CloudinaryUploadStream | null = null
            const readStream = fs.createReadStream(finalOutputPath)

            let settled = false
            const safeResolve = (v: unknown) => {
              if (settled) return
              settled = true
              resolve(v)
            }
            const safeReject = (err: unknown) => {
              if (settled) return
              settled = true
              reject(err)
            }

            const hardTimeoutMs = Number(process.env.CLOUDINARY_UPLOAD_HARD_TIMEOUT_MS ?? 12 * 60 * 1000)
            const timeoutHandle = setTimeout(() => {
              try {
                uploadStream?.destroy?.()
              } catch {
                // ignore
              }
              try {
                readStream.destroy()
              } catch {
                // ignore
              }
              safeReject({ name: 'TimeoutError', message: 'Upload hard timeout exceeded', http_code: 499 })
            }, Number.isFinite(hardTimeoutMs) ? hardTimeoutMs : 12 * 60 * 1000)

            const uploaderAny = cloudinary.uploader as unknown as {
              upload_chunked_stream?: (...args: unknown[]) => CloudinaryUploadStream
              upload_stream: (...args: unknown[]) => CloudinaryUploadStream
            }

            const options = {
              resource_type: 'video',
              timeout: 600000,
              chunk_size: 6_000_000,
            }

            const cb = (error: unknown, res: unknown) => {
              clearTimeout(timeoutHandle)
              if (error) safeReject(error)
              else safeResolve(res)
            }

            if (typeof uploaderAny.upload_chunked_stream === 'function') {
              uploadStream = uploaderAny.upload_chunked_stream(options, cb)
            } else {
              uploadStream = uploaderAny.upload_stream(options, cb)
            }

            try {
              ;(uploadStream as unknown as { on?: (ev: string, cb: (...args: unknown[]) => void) => void })?.on?.('error', (err: unknown) => {
                clearTimeout(timeoutHandle)
                try {
                  readStream.destroy()
                } catch {
                  // ignore
                }
                safeReject(err)
              })
            } catch {
              // ignore
            }

            readStream.on('error', (e) => {
              clearTimeout(timeoutHandle)
              try {
                uploadStream?.destroy?.()
              } catch {
                // ignore
              }
              safeReject(e)
            })

            readStream.pipe(uploadStream as unknown as NodeJS.WritableStream)
          })
        })

        const { videoUrl: rawVideoUrl, publicId: rawPublicId } = extractCloudinaryUploadFields(uploadResult)
        const cloudName = process.env.CLOUDINARY_CLOUD_NAME
        const derivedUrl = (typeof cloudName === 'string' && cloudName.length > 0 && rawPublicId)
          ? `https://res.cloudinary.com/${cloudName}/video/upload/${rawPublicId}.mp4`
          : ''
        const finalVideoUrl = rawVideoUrl || derivedUrl
        if (!finalVideoUrl || !rawPublicId) {
          const keys = uploadResult && typeof uploadResult === 'object' ? Object.keys(uploadResult as Record<string, unknown>) : []
          throw new Error(
            `Cloudinary upload returned unexpected shape (keys=${JSON.stringify(keys)}). ` +
            `videoUrl=${finalVideoUrl ? 'present' : 'missing'} publicId=${rawPublicId ? 'present' : 'missing'}`
          )
        }

        renderedClips.push(stripUndefinedDeep({
          ...clip,
          videoUrl: finalVideoUrl,
          publicId: rawPublicId,
          captionsUrl: captionsUrl ?? null,
        }));
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        clipErrors.push({ index: i, step: 'cloudinary_upload', message: msg });

        // Fallback (dev/local): keep the rendered file and serve it from our API.
        // This prevents the whole export from failing just because Cloudinary is flaky.
        const filename = path.basename(finalOutputPath)
        renderedClips.push(stripUndefinedDeep({
          ...clip,
          videoUrl: `/api/clip-file?projectId=${encodeURIComponent(projectId)}&file=${encodeURIComponent(filename)}`,
          publicId: `local:${filename}`,
          localFilename: filename,
          captionsUrl: captionsUrl ?? null,
        }));
      } finally {
        // Intentionally keep finalOutputPath in workDir.
        // Cloudinary's internal chunked upload may still read the file
        // after the Promise resolves, so deleting here can cause ENOENT.
      }
    }

    // Do not delete cached source video

    // 5. Update Firestore with rendered clips
    if (renderedClips.length === 0) {
      await updateDoc(projectRef, {
        status: 'clips_failed',
        updatedAt: serverTimestamp(),
        pipelineLock: null,
      });
      return NextResponse.json({ success: false, clips: [], clipErrors }, { status: 500 });
    }

    await updateDoc(projectRef, stripUndefinedDeep({
      clips: renderedClips,
      status: 'clips_rendered',
      updatedAt: serverTimestamp(),
      pipelineLock: null,
      clipErrors: clipErrors.length ? clipErrors : null,
      lastStep: 'generate-clips',
      lastError: clipErrors.length ? JSON.stringify(clipErrors) : null,
    }));

    return NextResponse.json({ success: true, clips: renderedClips, clipErrors });

  } catch (error) {
    console.error('Error in generate-clips API:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError);
        await updateDoc(projectRef, { status: 'clips_failed', pipelineLock: null, updatedAt: serverTimestamp(), lastStep: 'generate-clips', lastError: errorMessage });
      }
    } catch {
      // ignore
    }
    return NextResponse.json(
      { success: false, message: `Failed to generate clips: ${errorMessage}` },
      { status: 500 }
    );
  }
}

async function generateElevenLabsVoiceover(script: string, index: number, tempDir: string): Promise<string> {
  const voiceId = process.env.ELEVENLABS_VOICE_ID || 'pNInz6od1Svk0Rd67j';
  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': process.env.ELEVENLABS_API_KEY!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: script,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.4,
          similarity_boost: 0.8,
          style: 0.8, // Changed from string 'animated' to number
        },
      }),
    }
  );
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`ElevenLabs TTS error: ${response.status} ${err}`);
  }
  const buffer = await response.arrayBuffer();
  const voiceoverPath = path.join(tempDir, `voiceover_${index}.mp3`);
  fs.writeFileSync(voiceoverPath, Buffer.from(buffer));
  return voiceoverPath;
}

function extractJsonFromString(str: string): unknown {
  const firstBracket = str.indexOf('[');
  const firstBrace = str.indexOf('{');
  
  let start = -1;
  
  if (firstBracket === -1 && firstBrace === -1) {
    throw new Error('No JSON object or array found in the string.');
  }
  
  if (firstBracket === -1) {
    start = firstBrace;
  } else if (firstBrace === -1) {
    start = firstBracket;
  } else {
    start = Math.min(firstBracket, firstBrace);
  }
  
  const lastBracket = str.lastIndexOf(']');
  const lastBrace = str.lastIndexOf('}');
  
  const end = Math.max(lastBracket, lastBrace);
  
  if (start === -1 || end === -1) {
    throw new Error('Could not find a valid JSON object or array in the string.');
  }
  
  const jsonStr = str.substring(start, end + 1);
  
  try {
    const parsed = JSON.parse(jsonStr);
    // If the AI wraps the array in an object like { "clips": [...] }, extract it.
    if (typeof parsed === 'object' && !Array.isArray(parsed) && parsed && (parsed as Record<string, unknown>).clips) {
        return (parsed as Record<string, unknown>).clips;
    }
    return parsed;
  } catch {
    console.error("Failed to parse extracted JSON:", jsonStr);
    throw new Error('Failed to parse extracted JSON string.');
  }
}
