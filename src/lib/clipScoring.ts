/**
 * Multi-Factor Clip Scoring Engine
 * Comprehensive quality assessment for clips
 */

import type { HookType } from './hookDetection'

export interface ClipScore {
  // Individual component scores (0-100)
  hookStrength: number
  emotionalEngagement: number
  visualInterest: number
  audioQuality: number
  narrativeCoherence: number
  viralPotential: number

  // Composite scores
  overallScore: number // weighted average
  confidence: number // how confident we are in this score

  // Qualitative assessment
  strengths: string[]
  weaknesses: string[]
  recommendations: string[]

  // Metadata
  scoredAt: number
  version: string
}

export interface ScoringContext {
  clip: {
    startSec: number
    endSec: number
    duration: number
    transcript: string
  }
  hooks?: HookType[]
  emotions?: Array<{ emotion: string; intensity: number }>
  motion?: Array<{ intensity: number; type: string }>
  audio?: {
    hasMusic: boolean
    hasSpeech: boolean
    avgVolume: number
    peakCount: number
  }
  structure?: {
    hasHook: boolean
    hasBody: boolean
    hasPayoff: boolean
  }
  userPrompt?: string
}

/**
 * Calculate comprehensive clip score
 */
export function calculateClipScore(context: ScoringContext): ClipScore {
  const strengths: string[] = []
  const weaknesses: string[] = []
  const recommendations: string[] = []

  // 1. Hook Strength (25% weight)
  const hookStrength = scoreHookStrength(context, strengths, weaknesses)

  // 2. Emotional Engagement (20% weight)
  const emotionalEngagement = scoreEmotionalEngagement(context, strengths, weaknesses)

  // 3. Visual Interest (20% weight)
  const visualInterest = scoreVisualInterest(context, strengths, weaknesses)

  // 4. Audio Quality (15% weight)
  const audioQuality = scoreAudioQuality(context, strengths, weaknesses)

  // 5. Narrative Coherence (15% weight)
  const narrativeCoherence = scoreNarrativeCoherence(context, strengths, weaknesses)

  // 6. Viral Potential (5% weight)
  const viralPotential = scoreViralPotential(context, strengths, weaknesses)

  // Calculate weighted overall score
  const overallScore = Math.round(
    hookStrength * 0.25 +
    emotionalEngagement * 0.25 + // Increased from 0.20 as per plan
    visualInterest * 0.20 +
    audioQuality * 0.20 + // Increased from 0.15 to value energetic audio
    narrativeCoherence * 0.05 + // Reduced from 0.15 to make room
    viralPotential * 0.05
  )

  // Calculate confidence based on data availability
  const confidence = calculateConfidence(context)

  // Generate recommendations
  generateRecommendations(context, overallScore, recommendations)

  return {
    hookStrength,
    emotionalEngagement,
    visualInterest,
    audioQuality,
    narrativeCoherence,
    viralPotential,
    overallScore,
    confidence,
    strengths,
    weaknesses,
    recommendations,
    scoredAt: Date.now(),
    version: '2.0.1'
  }
}

/**
 * Score hook strength
 */
function scoreHookStrength(
  context: ScoringContext,
  strengths: string[],
  weaknesses: string[]
): number {
  let score = 0

  if (!context.hooks || context.hooks.length === 0) {
    weaknesses.push('No hooks detected in clip')
    return 30 // Base score for clips without detected hooks
  }

  // Find hooks in first 3 seconds (opening hooks are most important)
  const openingHooks = context.hooks.filter(h => h.startSec < 3)

  if (openingHooks.length > 0) {
    const bestOpeningHook = openingHooks.reduce((best, current) =>
      current.strength > best.strength ? current : best
    )

    score = bestOpeningHook.strength

    if (score >= 80) {
      strengths.push(`Strong ${bestOpeningHook.type} hook: "${bestOpeningHook.text.slice(0, 50)}..."`)
    } else if (score >= 60) {
      strengths.push(`Moderate ${bestOpeningHook.type} hook detected`)
    } else {
      weaknesses.push('Weak opening hook')
    }
  } else {
    // No opening hook, check for mid-clip hooks
    const midHooks = context.hooks.filter(h => h.startSec >= 3)

    if (midHooks.length > 0) {
      const bestMidHook = midHooks.reduce((best, current) =>
        current.strength > best.strength ? current : best
      )
      score = bestMidHook.strength * 0.7 // Penalty for not being at start
      weaknesses.push('Hook appears mid-clip rather than at start')
    } else {
      score = 40
      weaknesses.push('No clear hook detected')
    }
  }

  return Math.round(score)
}

/**
 * Score emotional engagement
 */
function scoreEmotionalEngagement(
  context: ScoringContext,
  strengths: string[],
  weaknesses: string[]
): number {
  if (!context.emotions || context.emotions.length === 0) {
    weaknesses.push('No emotional data available')
    return 50 // Neutral score
  }

  // Calculate average emotion intensity
  const avgIntensity = context.emotions.reduce((sum, e) => sum + e.intensity, 0) / context.emotions.length

  // Check for emotional variety
  const uniqueEmotions = new Set(context.emotions.map(e => e.emotion))
  const emotionalVariety = uniqueEmotions.size

  // Check for emotional peaks
  const peaks = context.emotions.filter(e => e.intensity > 75)

  let score = avgIntensity

  // Bonus for variety
  if (emotionalVariety >= 3) {
    score += 10
    strengths.push(`Rich emotional variety (${emotionalVariety} different emotions)`)
  } else if (emotionalVariety === 1) {
    weaknesses.push('Limited emotional range')
  }

  // Bonus for peaks
  if (peaks.length > 0) {
    score += 5
    strengths.push(`${peaks.length} emotional peak${peaks.length > 1 ? 's' : ''} detected`)
  }

  if (avgIntensity < 40) {
    weaknesses.push('Low emotional intensity')
  }

  return Math.min(100, Math.round(score))
}

/**
 * Score visual interest
 */
function scoreVisualInterest(
  context: ScoringContext,
  strengths: string[],
  weaknesses: string[]
): number {
  if (!context.motion || context.motion.length === 0) {
    weaknesses.push('No motion data available')
    return 50 // Neutral score
  }

  // Calculate average motion intensity
  const avgMotion = context.motion.reduce((sum, m) => sum + m.intensity, 0) / context.motion.length

  // Check for motion variety
  const motionTypes = new Set(context.motion.map(m => m.type))

  // Check for high-motion moments
  const highMotion = context.motion.filter(m => m.intensity > 70)

  let score = avgMotion

  // Bonus for variety
  if (motionTypes.size >= 2) {
    score += 10
    strengths.push('Varied visual content')
  }

  // Bonus for dynamic moments
  if (highMotion.length > 0) {
    score += 10
    strengths.push('Dynamic visual moments')
  } else if (avgMotion < 30) {
    weaknesses.push('Static or low-motion content')
  }

  return Math.min(100, Math.round(score))
}

/**
 * Score audio quality
 */
function scoreAudioQuality(
  context: ScoringContext,
  strengths: string[],
  weaknesses: string[]
): number {
  if (!context.audio) {
    weaknesses.push('No audio data available')
    return 50
  }

  let score = 60 // Base score

  // Speech presence
  if (context.audio.hasSpeech) {
    score += 20
    strengths.push('Clear speech present')
  } else {
    weaknesses.push('No speech detected')
  }

  // Music presence
  if (context.audio.hasMusic) {
    score += 10
    strengths.push('Background music adds energy')
  }

  // Volume dynamics (peaks indicate engaging audio) - Tuned for Laughter/Energy detection
  if (context.audio.peakCount > 4) {
    score += 20 // High bonus for very energetic audio (likely laughter or heated discussion)
    strengths.push('High-energy audio level (laughter/action)')
  } else if (context.audio.peakCount > 2) {
    score += 10
    strengths.push('Dynamic audio with multiple peaks')
  } else if (context.audio.peakCount === 0) {
    weaknesses.push('Flat audio with no peaks')
  }

  return Math.min(100, Math.round(score))
}

/**
 * Score narrative coherence
 */
function scoreNarrativeCoherence(
  context: ScoringContext,
  strengths: string[],
  weaknesses: string[]
): number {
  let score = 70 // Base score

  // Check clip structure
  if (context.structure) {
    if (context.structure.hasHook && context.structure.hasBody && context.structure.hasPayoff) {
      score = 95
      strengths.push('Complete hook-body-payoff structure')
    } else {
      const missing: string[] = []
      if (!context.structure.hasHook) missing.push('hook')
      if (!context.structure.hasBody) missing.push('body')
      if (!context.structure.hasPayoff) missing.push('payoff')

      score = 60
      weaknesses.push(`Incomplete structure (missing: ${missing.join(', ')})`)
    }
  }

  // Check duration (ideal: 15-45 seconds)
  const duration = context.clip.duration
  if (duration >= 15 && duration <= 45) {
    score += 5
  } else if (duration < 10) {
    score -= 10
    weaknesses.push('Clip too short for complete narrative')
  } else if (duration > 60) {
    score -= 10
    weaknesses.push('Clip too long, may lose viewer attention')
  }

  // Check transcript completeness
  const wordCount = context.clip.transcript.split(/\s+/).length
  if (wordCount < 10) {
    score -= 15
    weaknesses.push('Very little spoken content')
  } else if (wordCount > 20) {
    strengths.push('Substantial content')
  }

  return Math.min(100, Math.round(score))
}

/**
 * Score viral potential
 */
function scoreViralPotential(
  context: ScoringContext,
  strengths: string[],
  weaknesses: string[]
): number {
  let score = 50 // Base score

  // Strong opening hook increases viral potential
  if (context.hooks && context.hooks.some(h => h.startSec < 2 && h.strength > 80)) {
    score += 20
  }

  // High emotional intensity increases shareability
  if (context.emotions && context.emotions.some(e => e.intensity > 80)) {
    score += 15
  }

  // Optimal duration (20-30s is most shareable)
  const duration = context.clip.duration
  if (duration >= 20 && duration <= 30) {
    score += 15
  } else if (duration > 60) {
    score -= 10
  }

  return Math.min(100, Math.round(score))
}

/**
 * Calculate confidence in the score
 */
function calculateConfidence(context: ScoringContext): number {
  let confidence = 100

  // Reduce confidence for missing data
  if (!context.hooks || context.hooks.length === 0) confidence -= 15
  if (!context.emotions || context.emotions.length === 0) confidence -= 15
  if (!context.motion || context.motion.length === 0) confidence -= 15
  if (!context.audio) confidence -= 10
  if (!context.structure) confidence -= 10

  return Math.max(0, confidence)
}

/**
 * Generate actionable recommendations
 */
function generateRecommendations(
  context: ScoringContext,
  overallScore: number,
  recommendations: string[]
): void {
  // Low score recommendations
  if (overallScore < 60) {
    recommendations.push('Consider finding a different clip with stronger hooks')
    recommendations.push('Look for moments with higher emotional intensity')
  }

  // Hook recommendations
  if (!context.hooks || context.hooks.filter(h => h.startSec < 3).length === 0) {
    recommendations.push('Add a strong hook in the first 2-3 seconds')
    recommendations.push('Consider starting with a question or surprising statement')
  }

  // Duration recommendations
  const duration = context.clip.duration
  if (duration < 15) {
    recommendations.push('Extend clip to at least 15 seconds for complete narrative')
  } else if (duration > 45) {
    recommendations.push('Consider trimming to 30-45 seconds for better retention')
  }

  // Structure recommendations
  if (context.structure && !context.structure.hasPayoff) {
    recommendations.push('Add a satisfying conclusion or payoff moment')
  }

  // Enhancement recommendations
  if (overallScore >= 70) {
    recommendations.push('Add captions to emphasize key moments')
    recommendations.push('Consider zoom effects on hook moments')
    recommendations.push('Add background music if not present')
  }
}

/**
 * Compare two clips and return the better one
 */
export function compareClips(
  score1: ClipScore,
  score2: ClipScore
): { winner: 1 | 2; reason: string } {
  // Primary comparison: overall score
  if (Math.abs(score1.overallScore - score2.overallScore) > 5) {
    const winner = score1.overallScore > score2.overallScore ? 1 : 2
    return {
      winner,
      reason: `Clip ${winner} has significantly higher overall score (${winner === 1 ? score1.overallScore : score2.overallScore} vs ${winner === 1 ? score2.overallScore : score1.overallScore})`
    }
  }

  // Secondary comparison: hook strength (most important for engagement)
  if (Math.abs(score1.hookStrength - score2.hookStrength) > 10) {
    const winner = score1.hookStrength > score2.hookStrength ? 1 : 2
    return {
      winner,
      reason: `Clip ${winner} has stronger hook (${winner === 1 ? score1.hookStrength : score2.hookStrength} vs ${winner === 1 ? score2.hookStrength : score1.hookStrength})`
    }
  }

  // Tertiary comparison: confidence
  const winner = score1.confidence > score2.confidence ? 1 : 2
  return {
    winner,
    reason: `Clip ${winner} has higher scoring confidence`
  }
}

/**
 * Filter clips by minimum score threshold
 */
export function filterClipsByQuality(
  clips: Array<{ clip: any; score: ClipScore }>,
  minScore: number = 60
): Array<{ clip: any; score: ClipScore }> {
  return clips
    .filter(c => c.score.overallScore >= minScore)
    .sort((a, b) => b.score.overallScore - a.score.overallScore)
}
