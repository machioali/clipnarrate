/**
 * Boundary Detection System
 * Finds natural start and end points for clips
 */

export interface BoundaryCandidate {
  timestamp: number
  confidence: number // 0-100
  type: 'scene_start' | 'scene_end' | 'sentence_start' | 'sentence_end' | 'pause' | 'hook' | 'beat' | 'payoff'
  reasoning: string
  score: number
}

export interface BoundaryAnalysis {
  startCandidates: BoundaryCandidate[]
  endCandidates: BoundaryCandidate[]
  bestStart: BoundaryCandidate | null
  bestEnd: BoundaryCandidate | null
}

export interface BoundaryContext {
  transcript: Array<{ text: string; startSec: number; endSec: number }>
  emotions?: Array<{ startSec: number; endSec: number; emotion: string; intensity: number }>
  sceneChanges?: number[]
  silences?: Array<{ start: number; end: number }>
  audioBeats?: number[]
  hooks?: Array<{ startSec: number; endSec: number; strength: number }>
  contentType?: 'music' | 'commentary' | 'interview' | 'podcast' | 'mixed'
}

/**
 * Find optimal clip boundaries within a time range
 */
export function findOptimalBoundaries(
  targetStart: number,
  targetEnd: number,
  context: BoundaryContext,
  options: {
    searchWindowSec?: number
    minClipDuration?: number
    maxClipDuration?: number
  } = {}
): BoundaryAnalysis {
  const searchWindow = options.searchWindowSec || 3
  const minDuration = options.minClipDuration || 15
  const maxDuration = options.maxClipDuration || 60
  
  // Find start boundary candidates
  const startCandidates = findStartBoundaries(
    targetStart,
    searchWindow,
    context
  )
  
  // Find end boundary candidates
  const endCandidates = findEndBoundaries(
    targetEnd,
    searchWindow,
    context
  )
  
  // Select best boundaries that maintain valid duration
  const { bestStart, bestEnd } = selectBestBoundaries(
    startCandidates,
    endCandidates,
    minDuration,
    maxDuration,
    targetStart,
    targetEnd
  )
  
  return {
    startCandidates,
    endCandidates,
    bestStart,
    bestEnd
  }
}

/**
 * Find candidate start boundaries
 */
function findStartBoundaries(
  targetTime: number,
  searchWindow: number,
  context: BoundaryContext
): BoundaryCandidate[] {
  const candidates: BoundaryCandidate[] = []
  const searchStart = Math.max(0, targetTime - searchWindow)
  const searchEnd = targetTime + searchWindow
  
  // Content-aware scoring: music prioritizes beats, speech prioritizes sentences
  const isMusic = context.contentType === 'music'
  
  // 1. Sentence starts (high priority for speech, lower for music)
  const sentenceStarts = findSentenceStarts(context.transcript, searchStart, searchEnd)
  for (const start of sentenceStarts) {
    candidates.push({
      timestamp: start.timestamp,
      confidence: isMusic ? 60 : 85,
      type: 'sentence_start',
      reasoning: `Sentence begins: "${start.text.slice(0, 30)}..."`,
      score: isMusic ? 15 : 25
    })
  }
  
  // 2. Hook moments (highest priority)
  if (context.hooks) {
    for (const hook of context.hooks) {
      if (hook.startSec >= searchStart && hook.startSec <= searchEnd) {
        candidates.push({
          timestamp: hook.startSec,
          confidence: 95,
          type: 'hook',
          reasoning: `Strong hook detected (strength: ${hook.strength})`,
          score: 40
        })
      }
    }
  }
  
  // 3. Scene changes
  if (context.sceneChanges) {
    for (const sceneTime of context.sceneChanges) {
      if (sceneTime >= searchStart && sceneTime <= searchEnd) {
        candidates.push({
          timestamp: sceneTime,
          confidence: 80,
          type: 'scene_start',
          reasoning: 'Visual scene change detected',
          score: 30
        })
      }
    }
  }
  
  // 4. Speech pauses (after silence)
  if (context.silences) {
    for (const silence of context.silences) {
      if (silence.end >= searchStart && silence.end <= searchEnd) {
        // Duration of silence affects score
        const silenceDuration = silence.end - silence.start
        const pauseScore = silenceDuration > 0.5 ? 20 : 10
        
        candidates.push({
          timestamp: silence.end,
          confidence: 70,
          type: 'pause',
          reasoning: `Speech resumes after ${silenceDuration.toFixed(1)}s pause`,
          score: pauseScore
        })
      }
    }
  }
  
  // 5. Music beats (high priority for music, low for speech)
  if (context.audioBeats) {
    for (const beat of context.audioBeats) {
      if (beat >= searchStart && beat <= searchEnd) {
        candidates.push({
          timestamp: beat,
          confidence: isMusic ? 85 : 60,
          type: 'beat',
          reasoning: isMusic ? 'Music beat boundary (preferred for music)' : 'Music beat detected',
          score: isMusic ? 30 : 15
        })
      }
    }
  }
  
  // Sort by score (descending)
  return candidates.sort((a, b) => b.score - a.score)
}

/**
 * Find candidate end boundaries
 */
function findEndBoundaries(
  targetTime: number,
  searchWindow: number,
  context: BoundaryContext
): BoundaryCandidate[] {
  const candidates: BoundaryCandidate[] = []
  const searchStart = targetTime - searchWindow
  const searchEnd = targetTime + searchWindow
  
  // Content-aware scoring: music prioritizes beats, speech prioritizes sentences
  const isMusic = context.contentType === 'music'
  
  // 1. Sentence ends (highest priority for speech, lower for music)
  const sentenceEnds = findSentenceEnds(context.transcript, searchStart, searchEnd)
  for (const end of sentenceEnds) {
    candidates.push({
      timestamp: end.timestamp,
      confidence: isMusic ? 65 : 90,
      type: 'sentence_end',
      reasoning: `Complete sentence ends: "...${end.text.slice(-30)}"`,
      score: isMusic ? 20 : 35
    })
  }
  
  // 2. Emotional payoff moments
  if (context.emotions) {
    for (const emotion of context.emotions) {
      if (emotion.endSec >= searchStart && emotion.endSec <= searchEnd) {
        // High intensity emotions make good endings
        const emotionScore = emotion.intensity > 70 ? 40 : 25
        
        candidates.push({
          timestamp: emotion.endSec,
          confidence: 85,
          type: 'payoff',
          reasoning: `Emotional peak/resolution (intensity: ${emotion.intensity})`,
          score: emotionScore
        })
      }
    }
  }
  
  // 3. Scene changes
  if (context.sceneChanges) {
    for (const sceneTime of context.sceneChanges) {
      if (sceneTime >= searchStart && sceneTime <= searchEnd) {
        candidates.push({
          timestamp: sceneTime,
          confidence: 80,
          type: 'scene_end',
          reasoning: 'Visual scene transition',
          score: 30
        })
      }
    }
  }
  
  // 4. Speech pauses (before silence)
  if (context.silences) {
    for (const silence of context.silences) {
      if (silence.start >= searchStart && silence.start <= searchEnd) {
        const silenceDuration = silence.end - silence.start
        const pauseScore = silenceDuration > 0.5 ? 25 : 15
        
        candidates.push({
          timestamp: silence.start,
          confidence: 75,
          type: 'pause',
          reasoning: `Natural pause before ${silenceDuration.toFixed(1)}s silence`,
          score: pauseScore
        })
      }
    }
  }
  
  // 5. Music phrase endings
  if (context.audioBeats) {
    // Look for beat clusters that might indicate phrase endings
    const beatClusters = findBeatClusters(context.audioBeats, searchStart, searchEnd)
    for (const cluster of beatClusters) {
      candidates.push({
        timestamp: cluster.end,
        confidence: 65,
        type: 'beat',
        reasoning: 'Music phrase ending detected',
        score: 20
      })
    }
  }
  
  // Sort by score (descending)
  return candidates.sort((a, b) => b.score - a.score)
}

/**
 * Find sentence starts in transcript
 */
function findSentenceStarts(
  transcript: Array<{ text: string; startSec: number; endSec: number }>,
  searchStart: number,
  searchEnd: number
): Array<{ timestamp: number; text: string }> {
  const starts: Array<{ timestamp: number; text: string }> = []
  
  for (const segment of transcript) {
    if (segment.startSec >= searchStart && segment.startSec <= searchEnd) {
      const text = segment.text.trim()
      
      // Check if this looks like a sentence start
      if (text.length > 0) {
        const firstChar = text[0]
        const isCapitalized = firstChar === firstChar.toUpperCase()
        const startsWithArticle = /^(the|a|an|this|that|these|those)\s/i.test(text)
        
        if (isCapitalized || startsWithArticle) {
          starts.push({
            timestamp: segment.startSec,
            text: text
          })
        }
      }
    }
  }
  
  return starts
}

/**
 * Find sentence ends in transcript
 */
function findSentenceEnds(
  transcript: Array<{ text: string; startSec: number; endSec: number }>,
  searchStart: number,
  searchEnd: number
): Array<{ timestamp: number; text: string }> {
  const ends: Array<{ timestamp: number; text: string }> = []
  
  for (const segment of transcript) {
    if (segment.endSec >= searchStart && segment.endSec <= searchEnd) {
      const text = segment.text.trim()
      
      // Check if this looks like a sentence end
      if (text.length > 0) {
        const lastChar = text[text.length - 1]
        const endsWithPunctuation = /[.!?]$/.test(text)
        const endsWithCompletion = /\b(done|finished|complete|end|that's it)\b/i.test(text)
        
        if (endsWithPunctuation || endsWithCompletion) {
          ends.push({
            timestamp: segment.endSec,
            text: text
          })
        }
      }
    }
  }
  
  return ends
}

/**
 * Find beat clusters (groups of beats that might indicate phrase endings)
 */
function findBeatClusters(
  beats: number[],
  searchStart: number,
  searchEnd: number
): Array<{ start: number; end: number }> {
  const clusters: Array<{ start: number; end: number }> = []
  const beatsInRange = beats.filter(b => b >= searchStart && b <= searchEnd)
  
  if (beatsInRange.length < 2) return clusters
  
  // Group beats that are close together (within 2 seconds)
  let clusterStart = beatsInRange[0]
  let clusterEnd = beatsInRange[0]
  
  for (let i = 1; i < beatsInRange.length; i++) {
    const beat = beatsInRange[i]
    
    if (beat - clusterEnd <= 2) {
      clusterEnd = beat
    } else {
      if (clusterEnd - clusterStart >= 1) {
        clusters.push({ start: clusterStart, end: clusterEnd })
      }
      clusterStart = beat
      clusterEnd = beat
    }
  }
  
  // Add last cluster
  if (clusterEnd - clusterStart >= 1) {
    clusters.push({ start: clusterStart, end: clusterEnd })
  }
  
  return clusters
}

/**
 * Select best start and end boundaries that maintain valid duration
 */
function selectBestBoundaries(
  startCandidates: BoundaryCandidate[],
  endCandidates: BoundaryCandidate[],
  minDuration: number,
  maxDuration: number,
  targetStart: number,
  targetEnd: number
): { bestStart: BoundaryCandidate | null; bestEnd: BoundaryCandidate | null } {
  // If no candidates found, use original boundaries as fallback
  if (startCandidates.length === 0 || endCandidates.length === 0) {
    console.log('[boundaryDetection] No candidates found, using original boundaries as fallback')
    return {
      bestStart: {
        timestamp: targetStart,
        confidence: 50,
        type: 'sentence_start',
        reasoning: 'Fallback to original boundary',
        score: 10
      },
      bestEnd: {
        timestamp: targetEnd,
        confidence: 50,
        type: 'sentence_end',
        reasoning: 'Fallback to original boundary',
        score: 10
      }
    }
  }
  
  // Try to find the best combination that satisfies duration constraints
  let bestCombination: { start: BoundaryCandidate; end: BoundaryCandidate; score: number } | null = null
  
  for (const start of startCandidates) {
    for (const end of endCandidates) {
      const duration = end.timestamp - start.timestamp
      
      // Check duration constraints
      if (duration >= minDuration && duration <= maxDuration) {
        const combinedScore = start.score + end.score
        
        if (!bestCombination || combinedScore > bestCombination.score) {
          bestCombination = { start, end, score: combinedScore }
        }
      }
    }
  }
  
  if (bestCombination) {
    return {
      bestStart: bestCombination.start,
      bestEnd: bestCombination.end
    }
  }
  
  // Fallback: return highest scoring candidates even if duration is off
  return {
    bestStart: startCandidates[0] || null,
    bestEnd: endCandidates[0] || null
  }
}

/**
 * Validate that a boundary doesn't cut mid-word
 */
export function validateBoundary(
  timestamp: number,
  transcript: Array<{ text: string; startSec: number; endSec: number }>
): { valid: boolean; adjustedTimestamp?: number; reason?: string } {
  // Find the segment containing this timestamp
  const segment = transcript.find(
    s => timestamp >= s.startSec && timestamp <= s.endSec
  )
  
  if (!segment) {
    return { valid: true } // No segment found, assume valid
  }
  
  // Check if timestamp is at segment boundary (good)
  if (Math.abs(timestamp - segment.startSec) < 0.1 || 
      Math.abs(timestamp - segment.endSec) < 0.1) {
    return { valid: true }
  }
  
  // Timestamp is mid-segment, adjust to nearest boundary
  const distToStart = Math.abs(timestamp - segment.startSec)
  const distToEnd = Math.abs(timestamp - segment.endSec)
  
  const adjustedTimestamp = distToStart < distToEnd ? segment.startSec : segment.endSec
  
  return {
    valid: false,
    adjustedTimestamp,
    reason: `Adjusted from mid-segment to nearest boundary (${distToStart < distToEnd ? 'start' : 'end'})`
  }
}

/**
 * Ensure clip has complete thoughts/sentences
 */
export function validateClipCompleteness(
  startSec: number,
  endSec: number,
  transcript: Array<{ text: string; startSec: number; endSec: number }>
): { complete: boolean; issues: string[]; suggestions: string[] } {
  const issues: string[] = []
  const suggestions: string[] = []
  
  // Get segments in clip
  const clipSegments = transcript.filter(
    s => s.startSec >= startSec && s.endSec <= endSec
  )
  
  if (clipSegments.length === 0) {
    issues.push('No transcript segments in clip range')
    return { complete: false, issues, suggestions }
  }
  
  // Check first segment
  const firstSegment = clipSegments[0]
  const firstText = firstSegment.text.trim()
  
  if (firstText.length > 0) {
    const startsCapitalized = firstText[0] === firstText[0].toUpperCase()
    if (!startsCapitalized && !firstText.match(/^(and|but|so|then|now)/i)) {
      issues.push('Clip starts mid-sentence')
      suggestions.push('Adjust start to beginning of sentence')
    }
  }
  
  // Check last segment
  const lastSegment = clipSegments[clipSegments.length - 1]
  const lastText = lastSegment.text.trim()
  
  if (lastText.length > 0) {
    const endsWithPunctuation = /[.!?]$/.test(lastText)
    if (!endsWithPunctuation) {
      issues.push('Clip ends mid-sentence')
      suggestions.push('Adjust end to complete sentence')
    }
  }
  
  // Check for minimum content
  const totalText = clipSegments.map(s => s.text).join(' ').trim()
  if (totalText.split(/\s+/).length < 5) {
    issues.push('Clip has very little content')
    suggestions.push('Extend clip duration to include more content')
  }
  
  return {
    complete: issues.length === 0,
    issues,
    suggestions
  }
}
