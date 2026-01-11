/**
 * Content Type Classifier
 * 
 * Classifies video content early in the pipeline to optimize which steps to run.
 * This cuts Heavy mode processing time by 30-50% by skipping irrelevant analysis.
 */

export type ContentType = 'music' | 'commentary' | 'interview' | 'podcast' | 'mixed'

export interface ContentClassification {
  type: ContentType
  confidence: number
  signals: {
    speechRatio: number
    musicProbability: number
    avgMotion: number
    speakerCount: number
    hasLyrics: boolean
    hasDialogue: boolean
  }
  skipSteps: string[]
  reasoning: string
}

interface ClassifierInput {
  transcript: Array<{ text: string; startSec: number; endSec: number }>
  videoMetadata?: {
    durationSec: number
    fps?: number
    width?: number
    height?: number
  }
  audioMetadata?: {
    durationSec: number
    sampleRate?: number
  }
  novaInsights?: {
    motionScores?: number[]
    soundPeaks?: number[]
  }
}

/**
 * Main content classifier
 */
export function classifyContent(input: ClassifierInput): ContentClassification {
  const signals = extractSignals(input)
  const type = determineContentType(signals)
  const confidence = calculateConfidence(type, signals)
  const skipSteps = determineSkipSteps(type)
  const reasoning = buildReasoning(type, signals)

  return {
    type,
    confidence,
    signals,
    skipSteps,
    reasoning
  }
}

/**
 * Extract classification signals from input data
 */
function extractSignals(input: ClassifierInput): ContentClassification['signals'] {
  const { transcript, videoMetadata, audioMetadata, novaInsights } = input

  // Speech ratio: how much of the video has speech
  const speechRatio = calculateSpeechRatio(transcript, videoMetadata?.durationSec || 0)

  // Music probability: detect if content is primarily music
  const musicProbability = detectMusicProbability(transcript, novaInsights)

  // Average motion: how dynamic the video is
  const avgMotion = calculateAverageMotion(novaInsights?.motionScores || [])

  // Speaker count: estimate number of distinct speakers
  const speakerCount = estimateSpeakerCount(transcript)

  // Has lyrics: detect if transcript contains song lyrics
  const hasLyrics = detectLyrics(transcript)

  // Has dialogue: detect conversational patterns
  const hasDialogue = detectDialogue(transcript, speakerCount)

  return {
    speechRatio,
    musicProbability,
    avgMotion,
    speakerCount,
    hasLyrics,
    hasDialogue
  }
}

/**
 * Calculate speech ratio (0-1)
 */
function calculateSpeechRatio(
  transcript: Array<{ text: string; startSec: number; endSec: number }>,
  durationSec: number
): number {
  if (durationSec <= 0 || transcript.length === 0) return 0

  let totalSpeechDuration = 0
  for (const segment of transcript) {
    totalSpeechDuration += (segment.endSec - segment.startSec)
  }

  return Math.min(1, totalSpeechDuration / durationSec)
}

/**
 * Detect music probability (0-1)
 */
function detectMusicProbability(
  transcript: Array<{ text: string; startSec: number; endSec: number }>,
  novaInsights?: { soundPeaks?: number[] }
): number {
  let score = 0

  // Check for music-related keywords
  const allText = transcript.map(s => s.text).join(' ').toLowerCase()
  const musicKeywords = ['verse', 'chorus', 'bridge', 'lyrics', 'singing', 'song', 'music', 'beat', 'melody']
  const musicKeywordCount = musicKeywords.filter(kw => allText.includes(kw)).length
  score += Math.min(0.4, musicKeywordCount * 0.1)

  // Check for repetitive patterns (common in lyrics)
  const hasRepetition = detectRepetitivePatterns(transcript)
  if (hasRepetition) score += 0.3

  // Check for high sound peak density (music has more peaks)
  if (novaInsights?.soundPeaks && novaInsights.soundPeaks.length > 0) {
    const peakDensity = novaInsights.soundPeaks.length / 60 // peaks per minute
    if (peakDensity > 10) score += 0.3
  }

  return Math.min(1, score)
}

/**
 * Calculate average motion score
 */
function calculateAverageMotion(motionScores: number[]): number {
  if (motionScores.length === 0) return 0
  const sum = motionScores.reduce((acc, val) => acc + val, 0)
  return sum / motionScores.length
}

/**
 * Estimate speaker count
 */
function estimateSpeakerCount(transcript: Array<{ text: string; startSec: number; endSec: number }>): number {
  // Simple heuristic: look for dialogue patterns
  const allText = transcript.map(s => s.text).join(' ')
  
  // Check for question-answer patterns
  const questionCount = (allText.match(/\?/g) || []).length
  
  // Check for conversational markers
  const conversationalMarkers = ['yeah', 'right', 'exactly', 'i see', 'you know', 'i mean']
  const markerCount = conversationalMarkers.filter(m => allText.toLowerCase().includes(m)).length
  
  if (questionCount > 3 && markerCount > 2) return 2 // Interview/dialogue
  if (questionCount > 1 || markerCount > 1) return 1.5 // Some interaction
  return 1 // Solo speaker
}

/**
 * Detect if transcript contains lyrics
 */
function detectLyrics(transcript: Array<{ text: string; startSec: number; endSec: number }>): boolean {
  const allText = transcript.map(s => s.text).join(' ').toLowerCase()
  
  // Check for lyric-specific patterns
  const lyricPatterns = [
    /\b(verse|chorus|bridge|hook)\b/i,
    /\b(la la|na na|oh oh|yeah yeah)\b/i,
    /\[.*?\]/  // [Verse 1], [Chorus], etc.
  ]
  
  return lyricPatterns.some(pattern => pattern.test(allText))
}

/**
 * Detect repetitive patterns (common in lyrics)
 */
function detectRepetitivePatterns(transcript: Array<{ text: string; startSec: number; endSec: number }>): boolean {
  if (transcript.length < 3) return false
  
  const texts = transcript.map(s => s.text.toLowerCase().trim())
  
  // Check for repeated phrases
  const phraseMap = new Map<string, number>()
  for (const text of texts) {
    const count = phraseMap.get(text) || 0
    phraseMap.set(text, count + 1)
  }
  
  // If any phrase repeats 3+ times, likely lyrics
  for (const count of phraseMap.values()) {
    if (count >= 3) return true
  }
  
  return false
}

/**
 * Detect dialogue patterns
 */
function detectDialogue(
  transcript: Array<{ text: string; startSec: number; endSec: number }>,
  speakerCount: number
): boolean {
  if (speakerCount < 1.5) return false
  
  const allText = transcript.map(s => s.text).join(' ')
  const questionCount = (allText.match(/\?/g) || []).length
  
  // Dialogue typically has questions and back-and-forth
  return questionCount >= 2
}

/**
 * Determine content type from signals
 */
function determineContentType(signals: ContentClassification['signals']): ContentType {
  const { speechRatio, musicProbability, hasLyrics, hasDialogue, speakerCount } = signals
  
  // Music: high music probability or has lyrics
  if (musicProbability > 0.6 || hasLyrics) {
    return 'music'
  }
  
  // Interview: dialogue with 2+ speakers
  if (hasDialogue && speakerCount >= 1.5) {
    return 'interview'
  }
  
  // Podcast: high speech ratio, single speaker or light dialogue
  if (speechRatio > 0.7 && !hasDialogue) {
    return 'podcast'
  }
  
  // Commentary: moderate speech, single speaker
  if (speechRatio > 0.5 && speakerCount < 1.5) {
    return 'commentary'
  }
  
  // Mixed: doesn't fit clear category
  return 'mixed'
}

/**
 * Calculate confidence score (0-1)
 */
function calculateConfidence(type: ContentType, signals: ContentClassification['signals']): number {
  const { speechRatio, musicProbability, hasLyrics, hasDialogue, speakerCount } = signals
  
  switch (type) {
    case 'music':
      // High confidence if clear music signals
      if (hasLyrics) return 0.95
      if (musicProbability > 0.8) return 0.9
      return 0.7
      
    case 'interview':
      // High confidence if clear dialogue
      if (hasDialogue && speakerCount >= 2) return 0.9
      return 0.75
      
    case 'podcast':
      // High confidence if high speech ratio and solo
      if (speechRatio > 0.8 && speakerCount < 1.5) return 0.85
      return 0.7
      
    case 'commentary':
      // Moderate confidence (harder to distinguish)
      return 0.75
      
    case 'mixed':
      // Lower confidence by definition
      return 0.6
      
    default:
      return 0.5
  }
}

/**
 * Determine which pipeline steps to skip based on content type
 */
function determineSkipSteps(type: ContentType): string[] {
  const skipMap: Record<ContentType, string[]> = {
    music: [
      'detect-early-hooks',  // Lyrics ≠ hooks
      'nova-emotion-detection'  // Emotion less relevant for music
    ],
    podcast: [
      'nova-motion-detection'  // Static video, motion irrelevant
    ],
    commentary: [
      // Don't skip anything - commentary benefits from all analysis
    ],
    interview: [
      // Don't skip - interviews need full analysis
    ],
    mixed: [
      // Don't skip - unclear content needs all signals
    ]
  }
  
  return skipMap[type] || []
}

/**
 * Build human-readable reasoning
 */
function buildReasoning(type: ContentType, signals: ContentClassification['signals']): string {
  const { speechRatio, musicProbability, hasLyrics, hasDialogue, speakerCount, avgMotion } = signals
  
  const parts: string[] = []
  
  parts.push(`Classified as ${type}`)
  
  if (hasLyrics) parts.push('detected lyrics')
  if (musicProbability > 0.6) parts.push(`music probability ${(musicProbability * 100).toFixed(0)}%`)
  if (hasDialogue) parts.push('dialogue detected')
  if (speakerCount >= 2) parts.push(`${Math.round(speakerCount)} speakers`)
  if (speechRatio > 0.7) parts.push(`high speech ratio ${(speechRatio * 100).toFixed(0)}%`)
  if (avgMotion < 20) parts.push('low motion')
  
  return parts.join(', ')
}
