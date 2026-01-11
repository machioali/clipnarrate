/**
 * Advanced Hook Detection System
 * Detects multiple types of hooks with high accuracy
 */

export interface HookType {
  type: 'question' | 'surprise' | 'curiosity_gap' | 'conflict' | 'promise' | 'pattern_break' | 'statement'
  startSec: number
  endSec: number
  strength: number // 0-100
  text: string
  reasoning: string
  keywords: string[]
}

export interface HookAnalysis {
  hooks: HookType[]
  openingHookStrength: number // 0-100 for first 5 seconds
  midVideoHooks: HookType[]
  bestHook: HookType | null
}

// Hook pattern definitions
const HOOK_PATTERNS = {
  question: {
    patterns: [
      /^(did you know|have you ever|what if|why do|how does|can you believe|ever wonder)/i,
      /(what|why|how|when|where|who)\s+(is|are|was|were|do|does|did|would|could|should)/i,
      /\?$/
    ],
    powerWords: ['know', 'believe', 'wonder', 'think', 'imagine', 'realize'],
    baseStrength: 75
  },
  
  surprise: {
    patterns: [
      /^(i couldn't believe|this changed everything|you won't believe|shocking|incredible|amazing)/i,
      /(never expected|blew my mind|couldn't believe|was shocked|surprised me)/i,
      /(turns out|actually|surprisingly|shockingly)/i
    ],
    powerWords: ['shocking', 'incredible', 'unbelievable', 'amazing', 'unexpected', 'surprised'],
    baseStrength: 80
  },
  
  curiosity_gap: {
    patterns: [
      /^(wait until you see|the secret is|here's what|this is why|let me show you)/i,
      /(secret|hidden|revealed|discovered|found out|learned)/i,
      /(but first|before we|wait|hold on)/i
    ],
    powerWords: ['secret', 'hidden', 'revealed', 'discovered', 'truth', 'real'],
    baseStrength: 85
  },
  
  conflict: {
    patterns: [
      /^(this is why|the problem with|people fail|mistake|wrong)/i,
      /(problem|issue|mistake|fail|wrong|broken|bad)/i,
      /(versus|vs|against|battle|fight)/i
    ],
    powerWords: ['problem', 'fail', 'mistake', 'wrong', 'broken', 'issue'],
    baseStrength: 70
  },
  
  promise: {
    patterns: [
      /^(i'll show you|here's how|let me teach|i'm going to|you'll learn)/i,
      /(show you|teach you|help you|guide you|explain)/i,
      /(step by step|exactly how|the way to)/i
    ],
    powerWords: ['show', 'teach', 'learn', 'discover', 'master', 'achieve'],
    baseStrength: 72
  },
  
  pattern_break: {
    patterns: [
      /^(but|however|wait|actually|surprisingly|turns out)/i,
      /(changed my mind|was wrong|realized|discovered)/i
    ],
    powerWords: ['but', 'however', 'actually', 'turns out', 'realized'],
    baseStrength: 68
  },
  
  statement: {
    patterns: [
      /^(this is|here's|check out|look at)/i,
      /(most|best|worst|biggest|smallest|fastest|slowest)/i
    ],
    powerWords: ['most', 'best', 'worst', 'biggest', 'incredible', 'insane'],
    baseStrength: 60
  }
}

/**
 * Detect hooks in transcript segments
 */
export function detectHooks(
  transcript: Array<{ text: string; startSec: number; endSec: number }>,
  userPrompt?: string
): HookAnalysis {
  const hooks: HookType[] = []
  
  // Analyze each segment
  for (const segment of transcript) {
    const detectedHooks = analyzeSegmentForHooks(segment)
    hooks.push(...detectedHooks)
  }
  
  // Calculate opening hook strength (first 5 seconds)
  const openingSegments = transcript.filter(s => s.startSec < 5)
  const openingHooks = hooks.filter(h => h.startSec < 5)
  const openingHookStrength = calculateOpeningHookStrength(openingSegments, openingHooks)
  
  // Identify mid-video hooks (after 5 seconds)
  const midVideoHooks = hooks.filter(h => h.startSec >= 5)
  
  // Find best hook
  const bestHook = hooks.length > 0 
    ? hooks.reduce((best, current) => current.strength > best.strength ? current : best)
    : null
  
  return {
    hooks,
    openingHookStrength,
    midVideoHooks,
    bestHook
  }
}

/**
 * Analyze a single segment for hook patterns
 */
function analyzeSegmentForHooks(
  segment: { text: string; startSec: number; endSec: number }
): HookType[] {
  const hooks: HookType[] = []
  const text = segment.text.trim()
  
  if (!text || text.length < 10) return hooks
  
  // Check each hook type
  for (const [hookType, config] of Object.entries(HOOK_PATTERNS)) {
    let matchFound = false
    let matchedPattern = ''
    
    // Check if text matches any pattern
    for (const pattern of config.patterns) {
      if (pattern.test(text)) {
        matchFound = true
        matchedPattern = pattern.source
        break
      }
    }
    
    if (matchFound) {
      // Calculate strength based on pattern match and power words
      const powerWordCount = config.powerWords.filter(word => 
        text.toLowerCase().includes(word.toLowerCase())
      ).length
      
      const strength = Math.min(100, config.baseStrength + (powerWordCount * 5))
      
      // Extract keywords
      const keywords = extractKeywords(text)
      
      hooks.push({
        type: hookType as HookType['type'],
        startSec: segment.startSec,
        endSec: segment.endSec,
        strength,
        text,
        reasoning: `Detected ${hookType} pattern: "${matchedPattern.slice(0, 50)}..." with ${powerWordCount} power words`,
        keywords
      })
    }
  }
  
  return hooks
}

/**
 * Calculate opening hook strength for first 5 seconds
 */
function calculateOpeningHookStrength(
  openingSegments: Array<{ text: string; startSec: number; endSec: number }>,
  openingHooks: HookType[]
): number {
  if (openingSegments.length === 0) return 0
  
  // Base score from detected hooks
  const hookScore = openingHooks.length > 0
    ? Math.max(...openingHooks.map(h => h.strength))
    : 0
  
  // Bonus for immediate engagement (first 2 seconds)
  const immediateHooks = openingHooks.filter(h => h.startSec < 2)
  const immediateBonus = immediateHooks.length > 0 ? 15 : 0
  
  // Penalty for slow start (no text in first 2 seconds)
  const hasEarlyText = openingSegments.some(s => s.startSec < 2 && s.text.trim().length > 0)
  const slowStartPenalty = hasEarlyText ? 0 : -20
  
  return Math.max(0, Math.min(100, hookScore + immediateBonus + slowStartPenalty))
}

/**
 * Extract important keywords from text
 */
function extractKeywords(text: string): string[] {
  // Remove common words
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be',
    'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will',
    'would', 'could', 'should', 'may', 'might', 'must', 'can', 'this',
    'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they'
  ])
  
  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 3 && !stopWords.has(word))
  
  // Get unique words, sorted by frequency
  const wordFreq = new Map<string, number>()
  for (const word of words) {
    wordFreq.set(word, (wordFreq.get(word) || 0) + 1)
  }
  
  return Array.from(wordFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word)
}

/**
 * Score a hook based on multiple factors
 */
export function scoreHook(
  hook: HookType,
  context: {
    isOpening: boolean
    emotionIntensity?: number
    userPromptRelevance?: number
  }
): number {
  let score = hook.strength
  
  // Bonus for opening hooks
  if (context.isOpening) {
    score += 10
  }
  
  // Bonus for high emotion
  if (context.emotionIntensity && context.emotionIntensity > 70) {
    score += 5
  }
  
  // Bonus for relevance to user prompt
  if (context.userPromptRelevance && context.userPromptRelevance > 80) {
    score += 10
  }
  
  return Math.min(100, score)
}

/**
 * Find the best hook within a time range
 */
export function findBestHookInRange(
  hooks: HookType[],
  startSec: number,
  endSec: number
): HookType | null {
  const hooksInRange = hooks.filter(
    h => h.startSec >= startSec && h.endSec <= endSec
  )
  
  if (hooksInRange.length === 0) return null
  
  return hooksInRange.reduce((best, current) => 
    current.strength > best.strength ? current : best
  )
}
