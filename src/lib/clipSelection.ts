export type TranscriptSegment = {
  startSec: number
  endSec: number
  text: string
}

export type ClipSuggestion = {
  startSec: number
  endSec: number
  score: number
  reason: string
}

// Very simple keyword list you can tune later.
const HOOK_KEYWORDS = [
  'here\'s how',
  'this is why',
  'the secret',
  'tip',
  'trick',
  'mistake',
  'hack',
  'you need to',
  'do this',
  'watch this',
]

export function pickTopClips(
  segments: TranscriptSegment[],
  options?: {
    minClipSec?: number
    maxClipSec?: number
    maxClips?: number
  },
): ClipSuggestion[] {
  const minClipSec = options?.minClipSec ?? 20
  const maxClipSec = options?.maxClipSec ?? 60
  const maxClips = options?.maxClips ?? 3

  if (!segments.length) return []

  // 1) Build candidate windows by sliding over segments.
  const candidates: ClipSuggestion[] = []

  for (let i = 0; i < segments.length; i++) {
    const start = segments[i].startSec
    let end = segments[i].endSec
    let text = segments[i].text ?? ''

    for (let j = i + 1; j < segments.length && end - start < maxClipSec; j++) {
      const seg = segments[j]
      end = seg.endSec
      text += ' ' + (seg.text ?? '')

      const duration = end - start
      if (duration < minClipSec) continue
      if (duration > maxClipSec) break

      const score = scoreWindow({ startSec: start, endSec: end, text }, segments)
      candidates.push({ startSec: start, endSec: end, score, reason: buildReason(text) })
    }
  }

  if (!candidates.length) return []

  // 2) Sort by score (desc) and pick top non-overlapping.
  candidates.sort((a, b) => b.score - a.score)

  const selected: ClipSuggestion[] = []

  for (const cand of candidates) {
    if (selected.length >= maxClips) break

    const overlaps = selected.some((s) => rangesOverlap(s.startSec, s.endSec, cand.startSec, cand.endSec))
    if (overlaps) continue

    selected.push(cand)
  }

  return selected
}

function scoreWindow(
  win: { startSec: number; endSec: number; text: string },
  allSegments: TranscriptSegment[],
): number {
  const duration = win.endSec - win.startSec || 1

  // 1) Speech density: more words per second is better (less silence).
  const words = win.text.trim().split(/\s+/).filter(Boolean)
  const wordsPerSecond = words.length / duration

  // 2) Keyword bonus.
  const lower = win.text.toLowerCase()
  let keywordScore = 0
  for (const kw of HOOK_KEYWORDS) {
    if (lower.includes(kw)) keywordScore += 1
  }

  // 3) Positional penalty: avoid very first/last 5% of video.
  const totalDuration = allSegments[allSegments.length - 1].endSec
  const center = (win.startSec + win.endSec) / 2
  const relPos = center / (totalDuration || 1)

  let positionPenalty = 0
  if (relPos < 0.05 || relPos > 0.95) {
    positionPenalty = 0.5
  }

  // Simple weighted sum.
  const score = 1.5 * wordsPerSecond + 2 * keywordScore - positionPenalty
  return score
}

function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return Math.max(aStart, bStart) < Math.min(aEnd, bEnd)
}

function buildReason(text: string): string {
  // Very simple reason builder; you can replace with something smarter later.
  const lower = text.toLowerCase()
  if (HOOK_KEYWORDS.some((kw) => lower.includes(kw))) {
    return 'Contains a strong hook or tip.'
  }
  if (text.length > 200) {
    return 'Dense segment with a lot of spoken content.'
  }
  return 'Balanced length segment with good speech density.'
}

