import { NextResponse } from 'next/server';
import { doc, getDoc, updateDoc, serverTimestamp, runTransaction, type Transaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import crypto from 'crypto';

import { novaChatCompletion } from '@/lib/novaClient'

interface CandidateClip {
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
}

// Snap clip starts to transcript sentence boundaries to reduce mid-utterance cutoffs.
function snapStartsToSentenceBoundaries(
  clips: CandidateClip[],
  transcriptSegments: Array<Record<string, unknown>>,
  videoDurationSec: number,
): CandidateClip[] {
  if (!Array.isArray(clips) || clips.length === 0) return clips
  if (!Array.isArray(transcriptSegments) || transcriptSegments.length === 0) return clips

  const clamp = (v: number) => Math.max(0, Math.min(videoDurationSec, v))
  const starts: number[] = transcriptSegments.map((s) =>
    typeof (s as Record<string, unknown>)?.startSec === 'number' ? ((s as Record<string, unknown>).startSec as number) : 0,
  )
  if (starts.length === 0) return clips

  const findSegIdxFor = (t: number): number => {
    let lo = 0, hi = starts.length - 1, ans = 0
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (starts[mid] <= t) { ans = mid; lo = mid + 1 } else { hi = mid - 1 }
    }
    return ans
  }

  const MAX_BACK_SEC = 2.5 // Reduced from 6 to avoid dragging in too much context

  return clips.map((c) => {
    let start = typeof c.startSec === 'number' ? c.startSec : 0
    const end = typeof c.endSec === 'number' ? c.endSec : start
    const idx = findSegIdxFor(Math.max(0, start + 0.05))
    const boundary = starts[idx] ?? start
    const back = start - boundary
    if (back >= 0 && back <= MAX_BACK_SEC) {
      start = boundary
    }
    start = clamp(Math.max(0, start - 0.2)) // slightly more pad to capture breath/intake
    if (end <= start) start = Math.max(0, end - 1)
    return { ...c, startSec: start }
  })
}

// Snap clip ends to transcript sentence boundaries to reduce mid-utterance cutoffs.
function snapEndsToSentenceBoundaries(
  clips: CandidateClip[],
  transcriptSegments: Array<Record<string, unknown>>,
  videoDurationSec: number,
): CandidateClip[] {
  if (!Array.isArray(clips) || clips.length === 0) return clips
  if (!Array.isArray(transcriptSegments) || transcriptSegments.length === 0) return clips

  const clamp = (v: number) => Math.max(0, Math.min(videoDurationSec, v))

  // Build starts array for binary search
  const starts: number[] = transcriptSegments.map((s) =>
    typeof (s as Record<string, unknown>)?.startSec === 'number' ? ((s as Record<string, unknown>).startSec as number) : 0,
  )
  if (starts.length === 0) return clips

  const segEnd = (idx: number): number => {
    if (idx < 0) return 0
    if (idx >= starts.length - 1) return videoDurationSec
    return starts[idx + 1]
  }

  const findSegIdxFor = (t: number): number => {
    let lo = 0, hi = starts.length - 1, ans = 0
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (starts[mid] <= t) { ans = mid; lo = mid + 1 } else { hi = mid - 1 }
    }
    return ans
  }

  const MAX_EXTENSION_SEC = 8

  return clips.map((c) => {
    const start = typeof c.startSec === 'number' ? c.startSec : 0
    let end = typeof c.endSec === 'number' ? c.endSec : start
    const idx = findSegIdxFor(Math.max(0, end - 0.05))
    const boundary = segEnd(idx)
    const extension = boundary - end
    if (extension > 0 && extension <= MAX_EXTENSION_SEC) {
      end = boundary
    }
    end = clamp(end + 0.2) // tiny pad to avoid truncating phonemes
    if (end <= start) end = Math.min(videoDurationSec, start + 1)
    return { ...c, endSec: end }
  })
}

type ProjectData = {
  videoMetadata?: unknown;
  audioMetadata?: unknown;
  transcript?: unknown;
  novaVideoInsights?: unknown;
  prompt?: unknown;
  clipIntent?: unknown;
  status?: unknown;
  candidateClips?: unknown;
  stepAttempts?: unknown;
  pipelineLock?: unknown;
};

function compactNovaInsights(novaVideoInsights: unknown, maxChars: number): string {
  if (!novaVideoInsights || typeof novaVideoInsights !== 'object') return ''
  try {
    const raw = JSON.stringify(novaVideoInsights)
    if (raw.length <= maxChars) return raw
    return `${raw.slice(0, Math.max(0, maxChars - 40))}...<truncated:${raw.length} chars>`
  } catch {
    return ''
  }
}

function compactJson(value: unknown, maxChars: number): string {
  if (!value || (typeof value !== 'object' && typeof value !== 'string')) return ''
  try {
    const raw = typeof value === 'string' ? value : JSON.stringify(value)
    if (raw.length <= maxChars) return raw
    return `${raw.slice(0, Math.max(0, maxChars - 40))}...<truncated:${raw.length} chars>`
  } catch {
    return ''
  }
}

function safeJsonParse<T>(raw: string): T {
  const trimmed = raw.trim()
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim()
  return JSON.parse(withoutFences) as T
}

type MimoNarrativeSelectedClip = {
  startSec: number
  endSec: number
  hook: string
  whyHook: string
  openingLine?: string
  closingLine?: string
  hookScore: number
  endingScore: number
  noveltyScore?: number
  clarityScore?: number
  confidence?: number
  targetPlatforms?: string[]
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function extractPromptKeywords(prompt: string): string[] {
  const stop = new Set([
    'the',
    'and',
    'for',
    'with',
    'that',
    'this',
    'from',
    'your',
    'you',
    'want',
    'like',
    'make',
    'create',
    'clip',
    'clips',
    'video',
    'best',
    'good',
  ])

  return Array.from(
    new Set(
      prompt
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 4)
        .filter((s) => !stop.has(s)),
    ),
  ).slice(0, 12)
}

function countKeywordMatches(text: string, keywords: string[]): number {
  if (!text || keywords.length === 0) return 0
  const t = text.toLowerCase()
  let hits = 0
  for (const k of keywords) {
    if (t.includes(k)) hits += 1
  }
  return hits
}

function enforceMaxDuration(clips: CandidateClip[], videoDurationSec: number, maxSec: number): CandidateClip[] {
  if (!Array.isArray(clips) || clips.length === 0) return clips
  if (!Number.isFinite(videoDurationSec) || videoDurationSec <= 0) return clips
  if (!Number.isFinite(maxSec) || maxSec <= 0) return clips

  const clamp = (v: number) => Math.max(0, Math.min(videoDurationSec, v))

  return clips.map((c) => {
    const start = typeof c.startSec === 'number' ? c.startSec : 0
    const end = typeof c.endSec === 'number' ? c.endSec : start
    const dur = Math.max(0, end - start)
    if (dur <= maxSec) return { ...c, startSec: clamp(start), endSec: clamp(end) }
    const newEnd = clamp(start + maxSec)
    return { ...c, startSec: clamp(start), endSec: newEnd }
  })
}

function selectDiverseTopClips(clips: CandidateClip[], clipCount: number): CandidateClip[] {
  if (!Array.isArray(clips) || clips.length === 0) return []
  const sorted = [...clips].sort((a, b) => (b.preliminaryScore ?? 0) - (a.preliminaryScore ?? 0))
  const picked: CandidateClip[] = []

  const MIN_GAP_SEC = Number(process.env.FAST_MIN_GAP_SECONDS ?? 12)
  const minGap = Number.isFinite(MIN_GAP_SEC) && MIN_GAP_SEC >= 0 ? MIN_GAP_SEC : 12

  const overlapsOrTooClose = (a: CandidateClip, b: CandidateClip): boolean => {
    const a0 = a.startSec
    const a1 = a.endSec
    const b0 = b.startSec
    const b1 = b.endSec
    const overlap = Math.max(0, Math.min(a1, b1) - Math.max(a0, b0))
    if (overlap > 0) return true
    const gap = Math.min(Math.abs(a0 - b1), Math.abs(b0 - a1))
    return gap < minGap
  }

  for (const c of sorted) {
    if (picked.length >= clipCount) break
    if (c.endSec <= c.startSec) continue
    if (picked.some((p) => overlapsOrTooClose(p, c))) continue
    picked.push(c)
  }

  // If we didn't reach clipCount due to strict gap, relax and allow non-overlapping.
  if (picked.length < clipCount) {
    for (const c of sorted) {
      if (picked.length >= clipCount) break
      if (c.endSec <= c.startSec) continue
      const overlaps = picked.some((p) => Math.max(0, Math.min(p.endSec, c.endSec) - Math.max(p.startSec, c.startSec)) > 0)
      if (overlaps) continue
      if (picked.includes(c)) continue
      picked.push(c)
    }
  }

  return picked
}

function normalizeTextKey(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function dedupeCandidates(clips: CandidateClip[]): CandidateClip[] {
  const seen = new Set<string>()
  const out: CandidateClip[] = []
  for (const c of clips) {
    const timeKey = `${Math.round(c.startSec * 10) / 10}-${Math.round(c.endSec * 10) / 10}`
    const textKey = normalizeTextKey((c as unknown as Record<string, unknown>)?.hook as string)
    const key = `${timeKey}|${textKey.slice(0, 120)}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(c)
  }
  return out
}

function tokenizeForCluster(s: string): string[] {
  const t = normalizeTextKey(s)
  if (!t) return []
  const raw = t.split(' ').filter(Boolean)
  const stop = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'so', 'to', 'of', 'in', 'on', 'for', 'with', 'at', 'by',
    'is', 'are', 'was', 'were', 'be', 'been', 'being', 'do', 'does', 'did', 'you', 'your', 'we', 'they', 'i',
    'it', 'this', 'that', 'these', 'those', 'as', 'from', 'into', 'about', 'not', 'no', 'yes', 'just', 'like',
  ])
  return raw.filter((w) => w.length >= 3 && !stop.has(w)).slice(0, 40)
}

function jaccard(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0
  const sa = new Set(a)
  const sb = new Set(b)
  let inter = 0
  for (const x of sa) if (sb.has(x)) inter++
  const union = sa.size + sb.size - inter
  return union > 0 ? inter / union : 0
}

function limitPerCluster(args: { clips: CandidateClip[]; maxPerCluster: number; similarityThreshold: number }): CandidateClip[] {
  const { clips } = args
  const maxPerCluster = Math.max(1, Math.floor(args.maxPerCluster))
  const similarityThreshold = Number.isFinite(args.similarityThreshold) ? Math.max(0, Math.min(1, args.similarityThreshold)) : 0.42
  if (!Array.isArray(clips) || clips.length === 0) return []

  const clusters: Array<{ repTokens: string[]; picked: number }> = []
  const out: CandidateClip[] = []

  for (const c of clips) {
    const text = `${(c as unknown as Record<string, unknown>)?.hook ?? ''} ${(c as unknown as Record<string, unknown>)?.openingLine ?? ''} ${(c as unknown as Record<string, unknown>)?.whyHook ?? ''}`
    const toks = tokenizeForCluster(String(text))
    let assigned = -1
    let best = 0
    for (let i = 0; i < clusters.length; i++) {
      const sim = jaccard(toks, clusters[i].repTokens)
      if (sim > best) {
        best = sim
        assigned = i
      }
    }
    if (assigned >= 0 && best >= similarityThreshold) {
      if (clusters[assigned].picked >= maxPerCluster) continue
      clusters[assigned].picked++
      out.push(c)
      continue
    }
    clusters.push({ repTokens: toks, picked: 1 })
    out.push(c)
  }

  return out
}

function clampNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function pickTopIndices(values: number[], count: number, minGap: number): number[] {
  const scored = values
    .map((s, i) => ({ i, s: Number.isFinite(s) ? s : 0 }))
    .sort((a, b) => b.s - a.s)
  const picked: number[] = []
  for (const x of scored) {
    if (picked.length >= count) break
    if (x.s <= 0) break
    if (picked.some((p) => Math.abs(p - x.i) < minGap)) continue
    picked.push(x.i)
  }
  return picked.sort((a, b) => a - b)
}

function buildTimelineAnchors(args: {
  windowMax: number
  approxVideoDuration: number
  motionScores: number[]
  sceneChanges: number[]
  audioPeaksSec: number[]
  targetClipCount: number
}): number[] {
  const max = Number.isFinite(args.windowMax) && args.windowMax > 0 ? args.windowMax : (Number.isFinite(args.approxVideoDuration) ? args.approxVideoDuration : 0)
  const n = Number.isFinite(args.targetClipCount) ? Math.max(2, Math.min(20, Math.floor(args.targetClipCount))) : 8
  const out: number[] = []

  const spreadCount = Math.max(6, Math.min(18, n * 2))
  for (let i = 1; i <= spreadCount; i++) {
    const t = (i / (spreadCount + 1)) * max
    out.push(clampNum(Math.round(t), 0, Math.max(0, Math.floor(max))))
  }

  const ms = Array.isArray(args.motionScores) ? args.motionScores : []
  const motionTop = ms.length ? pickTopIndices(ms, Math.max(4, Math.min(12, n)), Math.max(8, Math.floor(max / 30))) : []
  out.push(...motionTop.map((t) => clampNum(Math.round(t), 0, Math.max(0, Math.floor(max)))))

  const sc = Array.isArray(args.sceneChanges) ? args.sceneChanges : []
  out.push(...sc.slice(0, Math.max(6, Math.min(20, n * 2))).map((t) => clampNum(Math.round(t), 0, Math.max(0, Math.floor(max)))))

  const ap = Array.isArray(args.audioPeaksSec) ? args.audioPeaksSec : []
  out.push(...ap.slice(0, Math.max(6, Math.min(20, n * 2))).map((t) => clampNum(Math.round(t), 0, Math.max(0, Math.floor(max)))))

  const uniq = Array.from(new Set(out.filter((t) => Number.isFinite(t))))
    .sort((a, b) => a - b)

  const minGap = Math.max(8, Math.floor(max / 80))
  const final: number[] = []
  for (const t of uniq) {
    if (final.length >= 40) break
    if (final.some((p) => Math.abs(p - t) < minGap)) continue
    final.push(t)
  }
  return final
}

function applyOpusStyleScoreAdjustments(args: { clips: CandidateClip[]; windowMax: number }): CandidateClip[] {
  const { clips, windowMax } = args
  const max = Number.isFinite(windowMax) && windowMax > 0 ? windowMax : 0

  return clips.map((c) => {
    const start = typeof c.startSec === 'number' ? c.startSec : 0
    const end = typeof c.endSec === 'number' ? c.endSec : start
    const dur = Math.max(0.001, end - start)

    // Penalize clips that start too early when we have a long window (prevents all clips from being in the intro)
    const earlyFrac = max > 0 ? start / max : 0
    const earlyPenalty = max >= 120 && earlyFrac < 0.08 ? 12 : max >= 120 && earlyFrac < 0.15 ? 6 : 0

    // Small bonus for reasonable duration (avoid edge-case ultra-short after snapping)
    const durBonus = dur >= 20 ? 4 : dur >= 12 ? 2 : 0

    const base = typeof c.preliminaryScore === 'number' ? c.preliminaryScore : 0
    const adjusted = clamp(base + durBonus - earlyPenalty, 1, 100)
    return { ...c, preliminaryScore: adjusted }
  })
}

function selectSpreadClips(args: { clips: CandidateClip[]; clipCount: number; windowMax: number }): CandidateClip[] {
  const { clips, clipCount, windowMax } = args
  if (!Array.isArray(clips) || clips.length === 0) return []

  const max = Number.isFinite(windowMax) && windowMax > 0 ? windowMax : 0
  const sorted = [...clips].sort((a, b) => (b.preliminaryScore ?? 0) - (a.preliminaryScore ?? 0))
  const picked: CandidateClip[] = []

  const bucketCountRaw = Number(process.env.FAST_SPREAD_BUCKETS ?? 4)
  const bucketCount = Number.isFinite(bucketCountRaw) ? clamp(bucketCountRaw, 2, 6) : 4
  const buckets: CandidateClip[][] = Array.from({ length: bucketCount }, () => [])

  for (const c of sorted) {
    const t = typeof c.startSec === 'number' ? c.startSec : 0
    const idx = max > 0 ? clamp(Math.floor((t / max) * bucketCount), 0, bucketCount - 1) : 0
    buckets[idx].push(c)
  }

  // First pass: try to take 1 from each bucket (spread across timeline)
  for (let pass = 0; pass < bucketCount && picked.length < clipCount; pass++) {
    for (let i = 0; i < bucketCount && picked.length < clipCount; i++) {
      const list = buckets[i]
      const next = list.find((c) => !picked.some((p) => {
        const overlap = Math.max(0, Math.min(p.endSec, c.endSec) - Math.max(p.startSec, c.startSec))
        if (overlap > 0) return true
        const gap = Math.min(Math.abs(p.startSec - c.endSec), Math.abs(c.startSec - p.endSec))
        const minGap = Number(process.env.FAST_MIN_GAP_SECONDS ?? 12)
        const mg = Number.isFinite(minGap) ? Math.max(0, minGap) : 12
        return gap < mg
      }))
      if (next) picked.push(next)
    }
  }

  // Fill remaining with diverse top clips
  if (picked.length < clipCount) {
    const remaining = sorted.filter((c) => !picked.includes(c))
    const fill = selectDiverseTopClips(remaining, clipCount - picked.length)
    picked.push(...fill)
  }

  return picked.slice(0, clipCount)
}

function getMinClipSeconds(): number {
  const n = Number(process.env.MIN_CLIP_SECONDS ?? 30)
  return Number.isFinite(n) && n > 0 ? n : 30
}

function enforceMinDuration(clips: CandidateClip[], videoDurationSec: number, minSec: number): CandidateClip[] {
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

    // Prefer expanding the end; if we hit video end, shift the start earlier.
    let newStart = start
    let newEnd = start + minSec
    if (newEnd > videoDurationSec) {
      newEnd = videoDurationSec
      newStart = Math.max(0, newEnd - minSec)
    }

    // If video shorter than minSec, just clamp to full duration.
    newStart = clamp(newStart)
    newEnd = clamp(newEnd)
    if (newEnd <= newStart) {
      newStart = 0
      newEnd = clamp(Math.max(end, Math.min(videoDurationSec, minSec)))
    }

    return { ...c, startSec: newStart, endSec: newEnd }
  })
}

export async function POST(request: Request) {
  let projectIdForError: string | null = null;
  try {
    const { projectId } = await request.json();
    projectIdForError = typeof projectId === 'string' ? projectId : null;
    if (!projectId) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 });
    }

    const projectRef = doc(db, 'editorProjects', projectId);

    // Retry logic for Firestore offline errors
    let projectSnap;
    let attempts = 0;
    const maxFirestoreAttempts = 3;
    const firestoreBaseDelay = 1000;

    while (true) {
      try {
        projectSnap = await getDoc(projectRef);
        break;
      } catch (error: any) {
        attempts++;
        if (attempts >= maxFirestoreAttempts || error.code !== 'unavailable') {
          throw error;
        }
        const delay = firestoreBaseDelay * Math.pow(2, attempts - 1);
        console.log(`[detect-clips] Firestore offline, retrying in ${delay}ms (attempt ${attempts}/${maxFirestoreAttempts})`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    if (!projectSnap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const project = projectSnap.data() as ProjectData;

    // Check if this is Heavy mode (generateRequested = true)
    const isHeavyMode = (project as Record<string, unknown>).generateRequested === true;

    const isFastMode = !isHeavyMode;

    // Track fallback reason for transparency
    let fallbackReason: string | undefined = undefined;

    // Use enhanced detection for Heavy mode
    if (isHeavyMode && process.env.ENABLE_ENHANCED_DETECTION !== '0') {
      console.log('[detect-clips] Using enhanced detection for Heavy mode');
      const origin = request.headers.get('origin') || 'http://localhost:3000';
      try {
        const enhancedResponse = await fetch(`${origin}/api/detect-clips-enhanced`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId }),
        });

        if (enhancedResponse.ok) {
          const enhancedData = await enhancedResponse.json();
          const clipsCount = enhancedData.structuredClips?.length || 0;
          console.log(`[detect-clips] Enhanced detection returned ${clipsCount} clips`);

          // If enhanced detection found clips, use them
          if (clipsCount > 0) {
            console.log('[detect-clips] Using enhanced clips');
            return NextResponse.json({
              ...enhancedData,
              detectionMode: 'enhanced',
              fallbackReason: null
            });
          }

          // If enhanced detection returned 0 clips, fall back to standard
          console.log('[detect-clips] Enhanced detection found 0 clips, falling back to standard');
          // Set fallback metadata for transparency
          fallbackReason = 'no_hooks_or_boundaries';
        } else {
          console.log('[detect-clips] Enhanced detection failed, falling back to standard');
          fallbackReason = 'enhanced_api_error';
        }
      } catch (error) {
        console.error('[detect-clips] Enhanced detection error, falling back:', error);
        fallbackReason = 'enhanced_exception';
      }
    }
    const videoMetadata = project.videoMetadata;
    const audioMetadata = project.audioMetadata ?? (project as Record<string, unknown>).audioMetadataPartial;
    const transcript = project.transcript ?? (project as Record<string, unknown>).transcriptPartial;
    if (!videoMetadata || !audioMetadata || !transcript) {
      return NextResponse.json({ error: 'Missing video/audio metadata or transcript' }, { status: 400 });
    }

    // FAST mode: MiMo reasoning to produce structured clips directly.
    // This mirrors your pipeline spec: candidate preselection (light) + MiMo JSON timestamps/hooks.
    if (isFastMode) {
      const debug = process.env.PIPELINE_DEBUG === '1'
      const transcriptSegments = Array.isArray(transcript) ? (transcript as Array<Record<string, unknown>>) : []
      const vm = videoMetadata as Record<string, unknown>
      const durationSec = typeof vm.durationSec === 'number'
        ? (vm.durationSec as number)
        : (typeof (vm as Record<string, unknown>).duration === 'number' ? ((vm as Record<string, unknown>).duration as number) : 0)

      const approxVideoDuration = Number.isFinite(durationSec) && durationSec > 0
        ? durationSec
        : (() => {
          const ms = (vm as Record<string, unknown>).motionScores
          return Array.isArray(ms) ? ms.length : 0
        })()

      const motionScores = Array.isArray((vm as Record<string, unknown>).motionScores)
        ? ((vm as Record<string, unknown>).motionScores as unknown[]).map((x) => (typeof x === 'number' && Number.isFinite(x) ? x : 0))
        : []
      const sceneChanges = Array.isArray((vm as Record<string, unknown>).sceneChanges)
        ? ((vm as Record<string, unknown>).sceneChanges as unknown[]).map((x) => (typeof x === 'number' && Number.isFinite(x) ? x : null)).filter((x): x is number => x !== null)
        : []
      const audioPeaksSec = Array.isArray((vm as Record<string, unknown>).audioPeaksSec)
        ? ((vm as Record<string, unknown>).audioPeaksSec as unknown[]).map((x) => (typeof x === 'number' && Number.isFinite(x) ? x : null)).filter((x): x is number => x !== null)
        : []

      const windowMax = transcriptSegments.length > 0
        ? Math.max(0, ...transcriptSegments.map((s) => (typeof s.endSec === 'number' ? (s.endSec as number) : 0)))
        : approxVideoDuration

      const userPrompt = typeof (project as Record<string, unknown>)?.prompt === 'string'
        ? ((project as Record<string, unknown>).prompt as string)
        : ''
      const clipIntent = typeof (project as Record<string, unknown>)?.clipIntent === 'string'
        ? ((project as Record<string, unknown>).clipIntent as string)
        : ''

      const combinedPrompt = [userPrompt, clipIntent].map((s) => (s || '').trim()).filter(Boolean).join(' | ')
      const promptKeywords = combinedPrompt ? extractPromptKeywords(combinedPrompt) : []

      // Condense transcript to keep token count reasonable while preserving pacing.
      const filteredTranscript = transcriptSegments
        .filter((s) => typeof s.text === 'string' && typeof s.startSec === 'number' && typeof s.endSec === 'number')
        .map((s) => ({ startSec: s.startSec, endSec: s.endSec, text: String(s.text).slice(0, 260) }))

      const MAX_SEGMENTS = Number(process.env.FAST_MAX_TRANSCRIPT_SEGMENTS ?? 140)
      const maxSegments = Number.isFinite(MAX_SEGMENTS) && MAX_SEGMENTS > 20 ? Math.min(220, Math.max(40, MAX_SEGMENTS)) : 140
      const stride = filteredTranscript.length > maxSegments ? Math.ceil(filteredTranscript.length / maxSegments) : 1
      const condensedTranscript = filteredTranscript.filter((_, idx) => idx % stride === 0).slice(0, maxSegments)

      if (debug) {
        console.log(`[detect-clips:fast] projectId=${projectId} transcriptSegments=${transcriptSegments.length} condensed=${condensedTranscript.length} windowMax=${windowMax.toFixed(2)} approxVideoDuration=${approxVideoDuration}`)
      }

      const targetClipCount = Number(process.env.FAST_TARGET_CLIP_COUNT ?? 10)
      const clipCount = Number.isFinite(targetClipCount) && targetClipCount > 0 ? Math.min(10, Math.max(2, targetClipCount)) : 10
      const minClipSec = Number(process.env.MIN_CLIP_SECONDS ?? 20)
      const maxClipSec = Number(process.env.FAST_MAX_CLIP_SECONDS ?? 55)
      const minSec = Number.isFinite(minClipSec) && minClipSec > 3 ? Math.min(60, Math.max(8, minClipSec)) : 20
      const maxSec = Number.isFinite(maxClipSec) && maxClipSec > minSec ? Math.min(90, Math.max(minSec + 5, maxClipSec)) : 55

      const candidateCountRaw = Number(process.env.FAST_CANDIDATE_CLIP_COUNT ?? Math.max(30, clipCount * 4))
      const candidateCount = Number.isFinite(candidateCountRaw) && candidateCountRaw > clipCount
        ? Math.min(60, Math.max(clipCount + 6, candidateCountRaw))
        : Math.min(60, Math.max(clipCount + 6, 30))

      const hardCandidateCountRaw = Number(process.env.FAST_HARD_CANDIDATE_COUNT ?? Math.max(80, candidateCount * 2))
      const hardCandidateCount = Number.isFinite(hardCandidateCountRaw) ? clamp(hardCandidateCountRaw, Math.max(clipCount + 10, 40), 120) : Math.max(80, candidateCount * 2)

      const anchors = buildTimelineAnchors({
        windowMax,
        approxVideoDuration,
        motionScores,
        sceneChanges,
        audioPeaksSec,
        targetClipCount: clipCount,
      })

      const novaInsightsCompact = compactNovaInsights((project as Record<string, unknown>)?.novaVideoInsights, 6500)

      const audioProsodyRaw = (project as Record<string, unknown>).audioProsody ?? (project as Record<string, unknown>).audioProsodyPartial
      const audioProsodyCompact = compactJson(audioProsodyRaw, 4500)

      const prompt = [
        'You are MiMo-V2-Flash, a pro short-form video editor.',
        'Task: find narrative-complete short clip moments from the transcript, optimized for TikTok / YouTube Shorts / Reels.',
        'You MUST avoid cuts that start or end mid-thought. Each clip should feel like a complete mini-story or complete answer.',
        '',
        `User prompt/context: ${userPrompt || '(none)'}`,
        `User clip intent (what to focus on): ${clipIntent || '(none)'}`,
        promptKeywords.length ? `Keywords to prioritize when possible: ${promptKeywords.join(', ')}` : 'Keywords to prioritize when possible: (none)',
        '',
        novaInsightsCompact
          ? 'Additional video analysis (Nova JSON) is provided below. Use it to improve clip choices (scene/action boundaries, visual beats) but ALWAYS ensure timestamps align with the transcript segments.'
          : 'Additional video analysis (Nova JSON): (none)',
        novaInsightsCompact ? novaInsightsCompact : '',
        '',
        audioProsodyCompact
          ? 'Additional audio prosody analysis (JSON) is provided below. Use it to improve cut points (pause-friendly endings, emphasis peaks, pacing).'
          : 'Additional audio prosody analysis (JSON): (none)',
        audioProsodyCompact ? audioProsodyCompact : '',
        '',
        `Constraints:`,
        `- Generate at least ${hardCandidateCount} candidate clips (more is better) and RETURN them all.`,
        `- Do NOT do the final selection yourself; we will rank and dedupe in code.`,
        `- Each clip duration must be between ${minSec} and ${maxSec} seconds.`,
        `- Use only timestamps within [0, ${Math.max(0, Math.floor(windowMax))}] seconds.`,
        `- Align start/end to sentence boundaries using the transcript segment timestamps.`,
        `- Avoid overlapping clips. Prefer diversity: different moments, spread out when possible.`,
        `- IMPORTANT: Do NOT return clips that are simply sequential chunks (e.g. 0:00-0:40 then 0:40-1:20 then 1:20-2:00).`,
        `- IMPORTANT: Avoid clips that start within ~8 seconds of the previous clip's end (leave breathing room).`,
        anchors.length ? `- Coverage anchors (seconds): ${JSON.stringify(anchors)}. Ensure many candidates are near these anchors (+/- 25s). Do NOT ignore late anchors.` : `- Coverage anchors (seconds): (none)`,
        `- If the transcript covers a long window, avoid choosing only clips from the first 15% of the timeline.`,
        `- Endings matter: the last 2 seconds should feel complete (no unfinished sentence).`,
        '',
        'VIRAL HOOK PRINCIPLES (PRIORITIZE THESE):',
        '1. Action-First: If visual data (Nova) suggests motion/action, bias towards starting the clip there.',
        '2. High Energy: prioritize segments with high audio peaks or emphasis in the transcript.',
        '3. Curiosity Gap: Start with a question, a controversial statement, or an incomplete thought that creates a "need to know" (but resolve it by the end).',
        '4. Face-First: If video analysis shows a clear face/speaker, prioritize that for human connection.',
        '',
        'Output format: JSON only, no markdown, no commentary.',
        'Schema:',
        '{"clips":[{"startSec":number,"endSec":number,"hook":string,"whyHook":string,"openingLine":string,"closingLine":string,"hookScore":number,"endingScore":number,"noveltyScore":number,"clarityScore":number,"confidence":number,"targetPlatforms":[string]}]}',
        '',
        'Transcript segments:',
        JSON.stringify(condensedTranscript),
      ].join('\n')

      const raw = await novaChatCompletion({
        model: 'xiaomi/mimo-v2-flash:free',
        messages: [{ role: 'user', content: prompt }],
      })

      let parsed: { clips?: MimoNarrativeSelectedClip[] } | null = null
      try {
        parsed = safeJsonParse<{ clips?: MimoNarrativeSelectedClip[] }>(raw)
      } catch {
        parsed = null
      }

      const clips = Array.isArray(parsed?.clips) ? parsed!.clips! : []
      const normalized = clips
        .filter((c) => isFiniteNumber(c.startSec) && isFiniteNumber(c.endSec) && c.endSec > c.startSec)
        .map((c, idx) => {
          const start = clamp(c.startSec, 0, windowMax)
          const end = clamp(c.endSec, 0, windowMax)
          const dur = Math.max(0, end - start)

          const conf = isFiniteNumber(c.confidence) ? clamp(c.confidence, 0, 1) : 0.7
          const hookScore = isFiniteNumber(c.hookScore) ? clamp(c.hookScore, 0, 10) : 6
          const endingScore = isFiniteNumber(c.endingScore) ? clamp(c.endingScore, 0, 10) : 6
          const noveltyScore = isFiniteNumber(c.noveltyScore) ? clamp(c.noveltyScore, 0, 10) : 5
          const clarityScore = isFiniteNumber(c.clarityScore) ? clamp(c.clarityScore, 0, 10) : 5

          const hook = typeof c.hook === 'string' ? c.hook.trim() : ''
          const whyHook = typeof c.whyHook === 'string' ? c.whyHook.trim() : ''
          const openingLine = typeof c.openingLine === 'string' ? c.openingLine.trim() : ''
          const closingLine = typeof c.closingLine === 'string' ? c.closingLine.trim() : ''
          const platforms = Array.isArray(c.targetPlatforms)
            ? c.targetPlatforms.filter((p) => typeof p === 'string').slice(0, 4)
            : []

          const keywordBonus = hook && promptKeywords.length ? Math.min(10, countKeywordMatches(`${hook} ${whyHook} ${openingLine}`, promptKeywords) * 2) : 0
          const durationBonus = Math.max(0, Math.min(8, dur - minSec))

          // 0..100 scoring with strong weight on hook + ending completeness.
          const score = Math.round(
            (hookScore * 7) +
            (endingScore * 6) +
            (clarityScore * 3) +
            (noveltyScore * 2) +
            (conf * 10) +
            durationBonus +
            keywordBonus,
          )

          return {
            id: `mimo_${idx + 1}`,
            startSec: start,
            endSec: end,
            preliminaryScore: clamp(score, 1, 100),
            reasons: [...new Set([
              hook ? `hook:${hook}` : '',
              whyHook ? `why:${whyHook}` : '',
              openingLine ? `open:${openingLine}` : '',
              closingLine ? `close:${closingLine}` : '',
              `scores(h:${hookScore.toFixed(1)},e:${endingScore.toFixed(1)})`,
              platforms.length ? `platforms:${platforms.join(',')}` : '',
            ].filter(Boolean))],
            signals: { motionPeak: false, soundPeak: false, emotion: null, sceneChange: false },
            hook,
            targetPlatforms: platforms,
            confidence: conf,
          }
        })

      let baseClips: CandidateClip[] = normalized

      if (baseClips.length === 0) {
        const max = windowMax > 0 ? windowMax : approxVideoDuration
        const count = clipCount
        const step = count > 0 && max > 0 ? max / (count + 1) : 0
        const fallback: CandidateClip[] = []
        for (let i = 0; i < count; i++) {
          const center = step ? step * (i + 1) : 0
          const half = minSec / 2
          let s = Math.max(0, center - half)
          let e = s + minSec
          if (e > max && max > 0) {
            e = max
            s = Math.max(0, e - minSec)
          }
          if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue
          fallback.push({
            startSec: s,
            endSec: e,
            preliminaryScore: 50 - i * 3,
            reasons: ['fallback:mimo_empty'],
            signals: { motionPeak: false, soundPeak: false, emotion: null, sceneChange: false },
          })
        }

        if (!fallback.length && max > 0) {
          const e = Math.min(max, minSec)
          if (e > 0) {
            fallback.push({
              startSec: 0,
              endSec: e,
              preliminaryScore: 40,
              reasons: ['fallback:mimo_empty_single'],
              signals: { motionPeak: false, soundPeak: false, emotion: null, sceneChange: false },
            })
          }
        }

        baseClips = fallback
      }

      const deduped = dedupeCandidates(baseClips)
      const clipped = enforceMaxDuration(enforceMinDuration(deduped, windowMax, minSec), windowMax, maxSec)
      const snapped = snapEndsToSentenceBoundaries(
        snapStartsToSentenceBoundaries(clipped, transcriptSegments, windowMax),
        transcriptSegments,
        windowMax,
      )

      const adjusted = applyOpusStyleScoreAdjustments({ clips: snapped, windowMax })
      const maxPerClusterRaw = Number(process.env.FAST_MAX_PER_CLUSTER ?? 2)
      const maxPerCluster = Number.isFinite(maxPerClusterRaw) ? clampNum(maxPerClusterRaw, 1, 4) : 2
      const clusterSimRaw = Number(process.env.FAST_CLUSTER_SIM_THRESHOLD ?? 0.42)
      const clusterSim = Number.isFinite(clusterSimRaw) ? clampNum(clusterSimRaw, 0.2, 0.8) : 0.42
      const clustered = limitPerCluster({ clips: adjusted, maxPerCluster, similarityThreshold: clusterSim })
      const selected = selectSpreadClips({ clips: clustered, clipCount, windowMax })

      if (debug) {
        console.log(`[detect-clips:fast] mimoCandidates raw=${normalized.length} deduped=${deduped.length} snapped=${snapped.length} selected=${selected.length}`)
        for (const c of selected) console.log(`[detect-clips:fast] pick start=${c.startSec.toFixed(2)} end=${c.endSec.toFixed(2)} score=${c.preliminaryScore} reason=${c.reasons?.[0] ?? ''}`)
      }

      const structuredClips = selected.map((c) => ({
        startSec: c.startSec,
        endSec: c.endSec,
        preliminaryScore: c.preliminaryScore,
        reason: c.reasons.length ? c.reasons.join('; ') : 'MiMo selection',
        mode: 'fast',
      }))

      // Retry logic for Firestore update
      let updateAttempts = 0;
      const updateMaxAttempts = 3;
      const updateBaseDelay = 1000;

      while (true) {
        try {
          await updateDoc(projectRef, {
            candidateClips: adjusted.map((c) => ({
              startSec: c.startSec,
              endSec: c.endSec,
              preliminaryScore: c.preliminaryScore,
              reasons: c.reasons,
              signals: c.signals,
            })),
            structuredClips,
            status: 'clips_detected',
            updatedAt: serverTimestamp(),
            pipelineLock: null,
            lastStep: 'detect-clips',
            lastError: null,
            clipDetectionMethod: 'mimo_fast_narrative',
            mimoModel: 'xiaomi/mimo-v2-flash:free',
          });
          break;
        } catch (error: any) {
          updateAttempts++;
          if (updateAttempts >= updateMaxAttempts || error.code !== 'unavailable') {
            throw error;
          }
          const delay = updateBaseDelay * Math.pow(2, updateAttempts - 1);
          console.log(`[detect-clips] Firestore update offline, retrying in ${delay}ms (attempt ${updateAttempts}/${updateMaxAttempts})`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }

      return NextResponse.json({
        success: true,
        detectionMode: 'mimo_fast_narrative',
        structuredClips,
      })
    }

    if (project?.status === 'clips_detected' && Array.isArray(project?.candidateClips) && project.candidateClips.length > 0) {
      return NextResponse.json({ success: true, candidateClips: project.candidateClips });
    }

    const lockKey = 'detect_clips';
    const runId = crypto.randomUUID();
    const nowMs = Date.now();
    const lockTtlMs = 5 * 60 * 1000;
    const maxAttempts = 3;

    const lockResult = await runTransaction(db, async (tx: Transaction) => {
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

      if (data?.status === 'clips_detected' && Array.isArray(data?.candidateClips) && data.candidateClips.length > 0) {
        return { ok: false, alreadyDone: true, candidateClips: data.candidateClips } as const;
      }

      if (data?.status === 'detecting_clips') {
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
        status: 'detecting_clips',
        pipelineLock: { key: lockKey, runId, untilMs: nowMs + lockTtlMs },
        stepAttempts: { ...(data?.stepAttempts ?? {}), [lockKey]: attempts + 1 },
        lastStep: 'detect-clips',
        updatedAt: serverTimestamp(),
      });
      return { ok: true } as const;
    });

    if ('alreadyDone' in lockResult && lockResult.alreadyDone) {
      return NextResponse.json({ success: true, candidateClips: lockResult.candidateClips });
    }

    if ('busy' in lockResult && lockResult.busy) {
      return NextResponse.json({ success: true, status: 'detecting_clips', runId: lockResult.runId });
    }

    if ('blocked' in lockResult && lockResult.blocked) {
      await updateDoc(projectRef, { status: 'detect_failed', pipelineLock: null, lastError: `detect-clips exceeded max attempts (${lockResult.attempts})`, updatedAt: serverTimestamp() });
      return NextResponse.json({ error: 'detect-clips exceeded max attempts' }, { status: 429 });
    }

    const vm = videoMetadata as Record<string, unknown>;
    const am = audioMetadata as Record<string, unknown>;

    const motionScores = Array.isArray(vm.motionScores) ? (vm.motionScores as number[]) : [];
    const sceneChanges = Array.isArray(vm.sceneChanges) ? (vm.sceneChanges as number[]) : [];
    const soundPeaks = Array.isArray(am.soundPeaks) ? (am.soundPeaks as number[]) : [];
    const soundPeaksSec = Array.isArray(am.soundPeaksSec) ? (am.soundPeaksSec as number[]) : [];
    const unifiedEmotionsByType = (() => {
      const u = (project as unknown as Record<string, unknown>)?.unifiedEmotionsByType;
      return u && typeof u === 'object' ? (u as Record<string, unknown>) : null;
    })();
    const unifiedEmotionTimeline = (() => {
      const u = (project as unknown as Record<string, unknown>)?.unifiedEmotionTimeline;
      return Array.isArray(u) ? (u as Array<Record<string, unknown>>) : null;
    })();
    const emotions = (unifiedEmotionsByType ?? ((am.emotions && typeof am.emotions === 'object' ? (am.emotions as Record<string, unknown>) : {}) as Record<string, unknown>)) as Record<string, unknown>;

    const transcriptSegments = Array.isArray(transcript) ? (transcript as Array<Record<string, unknown>>) : [];

    const userPrompt = typeof (project as Record<string, unknown>)?.prompt === 'string'
      ? ((project as Record<string, unknown>).prompt as string)
      : ''
    const clipIntent = typeof (project as Record<string, unknown>)?.clipIntent === 'string'
      ? ((project as Record<string, unknown>).clipIntent as string)
      : ''
    const combinedPrompt = [userPrompt, clipIntent].map((s) => (s || '').trim()).filter(Boolean).join(' | ')
    const promptKeywords = combinedPrompt ? extractPromptKeywords(combinedPrompt) : []

    const enableNovaInsights = process.env.ENABLE_NOVA_VIDEO_INSIGHTS === '1';
    const targetMinClipSec = Number(process.env.TARGET_MIN_CLIP_SEC ?? 8);
    const targetMaxClipSec = Number(process.env.TARGET_MAX_CLIP_SEC ?? 18);
    const novaClips: Array<{ startSec: number; endSec: number; score?: number; reason?: string }> = (() => {
      if (!enableNovaInsights) return [];
      const nvi = project?.novaVideoInsights;
      if (!nvi || typeof nvi !== 'object') return [];
      const clips = (nvi as Record<string, unknown>).clips;
      return Array.isArray(clips) ? (clips as Array<{ startSec: number; endSec: number; score?: number; reason?: string }>) : [];
    })();
    const novaBeats: Array<{ t: number; label?: string; strength?: number; emotion?: string | null }> = (() => {
      if (!enableNovaInsights) return [];
      const nvi = project?.novaVideoInsights;
      if (!nvi || typeof nvi !== 'object') return [];
      const beats = (nvi as Record<string, unknown>).beats;
      return Array.isArray(beats)
        ? (beats as Array<{ t: number; label?: string; strength?: number; emotion?: string | null }>)
        : [];
    })();

    // Helper to map seconds to nearest indices
    const secToMotionIdx = (sec: number) => Math.floor(sec);
    const secToTranscriptIdx = (sec: number, segments: Array<Record<string, unknown>>) => {
      const i = segments.findIndex((s, idx) => {
        const start = typeof s.startSec === 'number' ? (s.startSec as number) : -Infinity;
        const nextStart = typeof segments[idx + 1]?.startSec === 'number' ? (segments[idx + 1].startSec as number) : Infinity;
        return start <= sec && nextStart > sec;
      });
      return Math.max(0, i);
    };

    // Detect candidate clips
    const candidates: CandidateClip[] = [];
    const minClipDuration = 5; // seconds (heuristic layer)
    const maxClipDuration = 30; // seconds (heuristic layer)
    const windowSeconds = 3;

    console.log(`Motion scores length: ${motionScores.length}`);
    console.log(`Sound peaks: ${soundPeaks.length}`);
    console.log(`Transcript segments: ${transcriptSegments.length}`);
    console.log(`Emotions detected: ${Object.keys(emotions).length}`);
    if (unifiedEmotionTimeline) {
      console.log(`Unified emotion timeline events: ${unifiedEmotionTimeline.length}`);
    }

    if (novaClips.length > 0) {
      console.log(`Nova video insights clips: ${novaClips.length}`);
    }
    if (novaBeats.length > 0) {
      console.log(`Nova video insights beats: ${novaBeats.length}`);
    }

    // Seed candidates from Nova video insights (if present)
    // This helps normalize durations and improve slicing quality without replacing ffmpeg.
    for (let i = 0; i < novaClips.length; i++) {
      const c = novaClips[i];
      if (typeof c?.startSec !== 'number' || typeof c?.endSec !== 'number') continue;
      if (c.endSec <= c.startSec) continue;

      const startSec = Math.max(0, c.startSec);
      const endSec = Math.min(motionScores.length, c.endSec);
      if (endSec <= startSec) continue;

      const dur = endSec - startSec;
      // Drop extremely short/long outliers, keep mostly in target band.
      if (dur < Math.max(3, targetMinClipSec - 4)) continue;
      if (dur > Math.max(25, targetMaxClipSec + 10)) continue;

      const sec = Math.floor(startSec);
      const motionIdx = secToMotionIdx(sec);
      const motionScore = motionScores[motionIdx] ?? 0;
      const motionPeak = motionScore > 10;
      const peakSeconds: number[] = Array.isArray(soundPeaksSec)
        ? soundPeaksSec
        : Array.isArray(soundPeaks)
          ? soundPeaks
          : [];
      const soundPeak = peakSeconds.some((peak: number) => Math.abs(peak - sec) < 2);
      const emotion = (() => {
        if (unifiedEmotionTimeline) {
          const hit = unifiedEmotionTimeline.find((v) => {
            if (!v || typeof v !== 'object') return false;
            const e = v as Record<string, unknown>;
            return typeof e.startSec === 'number' && typeof e.endSec === 'number' && e.startSec <= sec && e.endSec >= sec;
          });
          if (!hit) return null;
          const e = hit as Record<string, unknown>;
          return typeof e.emotion === 'string' ? (e.emotion as string) : null;
        }
        const flat = Object.values(emotions as Record<string, unknown>).flat();
        const hit = flat.find((v) => {
          if (!v || typeof v !== 'object') return false;
          const e = v as Record<string, unknown>;
          return typeof e.startSec === 'number' && typeof e.endSec === 'number' && e.startSec <= sec && e.endSec >= sec;
        });
        if (!hit || typeof hit !== 'object') return null;
        const e = hit as Record<string, unknown>;
        return typeof e.emotion === 'string' ? (e.emotion as string) : null;
      })();
      const sceneChange = sceneChanges.some((change: number) => Math.abs(change - sec) < 2);

      const reasons: string[] = ['nova video insight'];
      if (typeof c?.reason === 'string' && c.reason) reasons.push(c.reason);
      if (motionPeak) reasons.push('motion peak');
      if (soundPeak) reasons.push('sound peak');
      if (emotion) reasons.push(`emotion: ${emotion}`);
      if (sceneChange) reasons.push('scene change');

      const baseScore = typeof c?.score === 'number' ? c.score : 60;
      const prelim = Math.max(10, Math.min(100, Math.round(baseScore)));

      candidates.push({
        startSec,
        endSec,
        preliminaryScore: prelim,
        reasons: [...new Set(reasons)],
        signals: { motionPeak, soundPeak, emotion, sceneChange },
      });
    }

    for (let sec = 0; sec < motionScores.length; sec += windowSeconds) {
      const motionIdx = secToMotionIdx(sec);
      const motionScore = motionScores[motionIdx] ?? 0;
      const motionPeak = motionScore > 10; // Lowered threshold from 25

      const peakSeconds: number[] = Array.isArray(soundPeaksSec)
        ? soundPeaksSec
        : Array.isArray(soundPeaks)
          ? soundPeaks
          : [];
      const soundPeak = peakSeconds.some((peak: number) => Math.abs(peak - sec) < 2);

      const transcriptIdx = secToTranscriptIdx(sec, transcriptSegments);
      const segment = transcriptSegments[transcriptIdx] as unknown;
      const segmentText = (() => {
        if (!segment || typeof segment !== 'object') return '';
        const s = segment as Record<string, unknown>;
        return typeof s.text === 'string' ? s.text : '';
      })();
      const emotion = (() => {
        const flat = Object.values(emotions as Record<string, unknown>).flat();
        const hit = flat.find((v) => {
          if (!v || typeof v !== 'object') return false;
          const e = v as Record<string, unknown>;
          return typeof e.startSec === 'number' && typeof e.endSec === 'number' && e.startSec <= sec && e.endSec >= sec;
        });
        if (!hit || typeof hit !== 'object') return null;
        const e = hit as Record<string, unknown>;
        return typeof e.emotion === 'string' ? e.emotion : null;
      })();

      const sceneChange = sceneChanges.some((change: number) => Math.abs(change - sec) < 2);

      const nearestBeat =
        novaBeats.length > 0
          ? novaBeats
            .filter((b) => typeof b?.t === 'number' && Math.abs(b.t - sec) <= 2)
            .sort((a, b) => Math.abs((a.t ?? 0) - sec) - Math.abs((b.t ?? 0) - sec))[0]
          : null;
      const beatStrength = typeof nearestBeat?.strength === 'number' ? nearestBeat.strength : 0;
      const beatEmotion = typeof nearestBeat?.emotion === 'string' ? nearestBeat.emotion : null;

      // Combine signals into a preliminary score
      let score = 0;
      const reasons: string[] = [];

      if (motionPeak) { score += 25; reasons.push('motion peak'); }
      if (soundPeak) { score += 25; reasons.push('sound peak'); }
      if (emotion) { score += 20; reasons.push(`emotion: ${emotion}`); }
      if (sceneChange) { score += 15; reasons.push('scene change'); }
      if (segmentText.length > 20) { score += 10; reasons.push('dialogue present'); }

      if (promptKeywords.length > 0) {
        const matchCount = countKeywordMatches(segmentText, promptKeywords)
        if (matchCount > 0) {
          score += Math.min(15, matchCount * 5)
          reasons.push('prompt match')
        }
      }

      // Nova beat boost (video-understanding assist)
      if (enableNovaInsights && beatStrength > 0) {
        // strength is expected 0-100; scale to a modest boost
        score += Math.min(25, Math.max(0, Math.round(beatStrength / 4)));
        reasons.push('nova beat');
        if (beatEmotion) reasons.push(`nova emotion: ${beatEmotion}`);
      }

      // Only keep candidates with a meaningful score (lowered from 30)
      if (score >= 15) {
        const startSec = sec;
        let endSec = Math.min(sec + minClipDuration, motionScores.length);
        // Prefer to extend until next signal drop
        while (endSec - startSec < maxClipDuration && endSec < motionScores.length) {
          const nextIdx = secToMotionIdx(endSec);
          if (motionScores[nextIdx] < 15) break;
          endSec += 1;
        }

        // Normalize extreme durations slightly toward target band when enabled.
        if (enableNovaInsights) {
          const dur = endSec - startSec;
          if (dur < targetMinClipSec) {
            endSec = Math.min(motionScores.length, startSec + targetMinClipSec);
          }
          if (dur > targetMaxClipSec + 12) {
            endSec = Math.min(motionScores.length, startSec + (targetMaxClipSec + 4));
          }
        }

        candidates.push({
          startSec,
          endSec,
          preliminaryScore: Math.min(100, score),
          reasons,
          signals: { motionPeak, soundPeak, emotion, sceneChange },
        });
      }
    }

    // Merge overlapping candidates
    const merged = mergeOverlapping(candidates);

    // Enforce a minimum duration for usability (e.g. 30s).
    const minClipSeconds = getMinClipSeconds()
    const videoDurationSec = motionScores.length
    const mergedNormalized = enforceMinDuration(merged, videoDurationSec, minClipSeconds)
    // Snap clip ends to sentence boundaries to avoid cutting off mid-speech
    const mergedSnapped = snapEndsToSentenceBoundaries(mergedNormalized, transcriptSegments, videoDurationSec)
    const mergedFinal = mergeOverlapping(mergedSnapped)

    // Hard rejection: if content is too weak, do NOT export a low-quality fallback clip.
    // This preserves user trust by explicitly recommending recovery/commentary mode.
    const meaningfulWordCount = (() => {
      const text = transcriptSegments
        .map((s) => (typeof s?.text === 'string' ? (s.text as string) : ''))
        .join(' ')
        .toLowerCase();
      const tokens = text
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(Boolean);
      const stop = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'to', 'of', 'in', 'on', 'for', 'with', 'it', 'this', 'that', 'i', 'im', 'i\'m', 'you', 'we', 'they', 'yeah', 'uh', 'um']);
      return tokens.filter((t) => t.length > 2 && !stop.has(t)).length;
    })();

    const hasEmotionSignal = (() => {
      if (unifiedEmotionTimeline && unifiedEmotionTimeline.length > 0) return true;
      return Object.keys(emotions ?? {}).length > 0;
    })();
    const hasSoundSignal = soundPeaksSec.length > 0;
    const hasMotionSignal = motionScores.some((m) => (typeof m === 'number' ? m : 0) > 12);

    const shouldReject = merged.length === 0 && meaningfulWordCount < 3 && !hasEmotionSignal && !hasSoundSignal && !hasMotionSignal;
    if (shouldReject) {
      const reason = `Weak content: too little meaningful speech (${meaningfulWordCount} words) and no strong motion/sound/emotion signals.`;
      await updateDoc(projectRef, {
        status: 'rejected_weak_content',
        rejectionReason: reason,
        recoverySuggestion: 'commentary_mode',
        updatedAt: serverTimestamp(),
        pipelineLock: null,
        lastStep: 'detect-clips',
        lastError: null,
      });
      return NextResponse.json({ success: false, rejected: true, reason, suggestion: 'commentary_mode' }, { status: 200 });
    }

    const fallbackUsed = mergedFinal.length === 0;
    const finalClips: CandidateClip[] = mergedFinal;

    console.log(`Detected ${candidates.length} candidate clips, merged to ${mergedFinal.length} final clips`);

    await updateDoc(projectRef, {
      candidateClips: finalClips,
      status: 'clips_detected',
      updatedAt: serverTimestamp(),
      pipelineLock: null,
      lastStep: 'detect-clips',
      lastError: null,
      clipDetectionFallbackUsed: fallbackUsed,
    });

    return NextResponse.json({
      success: true,
      candidateClips: finalClips,
      fallbackUsed,
      detectionMode: typeof fallbackReason !== 'undefined' ? 'fallback' : 'standard',
      fallbackReason: typeof fallbackReason !== 'undefined' ? fallbackReason : null
    });

  } catch (error) {
    console.error('Error in detect-clips:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError);
        await updateDoc(projectRef, { status: 'detect_failed', pipelineLock: null, updatedAt: serverTimestamp(), lastStep: 'detect-clips', lastError: errorMessage });
      }
    } catch {
      // ignore
    }
    return NextResponse.json({ error: `Failed to detect clips: ${errorMessage}` }, { status: 500 });
  }
}

function mergeOverlapping(clips: CandidateClip[]): CandidateClip[] {
  if (!clips.length) return [];
  const sorted = clips.sort((a, b) => a.startSec - b.startSec);
  const merged: CandidateClip[] = [sorted[0]];

  for (const current of sorted.slice(1)) {
    const last = merged[merged.length - 1];
    if (current.startSec <= last.endSec + 2) {
      // Overlap or close: merge
      last.endSec = Math.max(last.endSec, current.endSec);
      last.preliminaryScore = Math.max(last.preliminaryScore, current.preliminaryScore);
      last.reasons = [...new Set([...last.reasons, ...current.reasons])];
      last.signals = {
        motionPeak: last.signals.motionPeak || current.signals.motionPeak,
        soundPeak: last.signals.soundPeak || current.signals.soundPeak,
        emotion: last.signals.emotion || current.signals.emotion,
        sceneChange: last.signals.sceneChange || current.signals.sceneChange,
      };
    } else {
      merged.push(current);
    }
  }
  return merged;
}
