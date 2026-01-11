/**
 * Clip Structure Validation System
 * Ensures clips have proper hook-body-payoff structure
 */

import type { HookType } from './hookDetection'

export interface ClipStructure {
  hasHook: boolean // First 2-3 seconds
  hasBody: boolean // Middle content
  hasPayoff: boolean // Satisfying ending
  structure: 'complete' | 'incomplete' | 'weak'
  
  hookQuality: number // 0-100
  bodyQuality: number // 0-100
  payoffQuality: number // 0-100
  
  issues: string[]
  suggestions: string[]
  
  // Detailed breakdown
  hookSegment?: { startSec: number; endSec: number; content: string }
  bodySegment?: { startSec: number; endSec: number; content: string }
  payoffSegment?: { startSec: number; endSec: number; content: string }
}

export interface StructureContext {
  clip: {
    startSec: number
    endSec: number
    duration: number
  }
  transcript: Array<{ text: string; startSec: number; endSec: number }>
  hooks?: HookType[]
  emotions?: Array<{ startSec: number; endSec: number; emotion: string; intensity: number }>
}

/**
 * Validate clip structure
 */
export function validateClipStructure(context: StructureContext): ClipStructure {
  const issues: string[] = []
  const suggestions: string[] = []
  
  // 1. Analyze hook (first 2-3 seconds)
  const hookAnalysis = analyzeHookSegment(context)
  
  // 2. Analyze body (middle content)
  const bodyAnalysis = analyzeBodySegment(context)
  
  // 3. Analyze payoff (last 2-3 seconds)
  const payoffAnalysis = analyzePayoffSegment(context)
  
  // Determine overall structure quality
  const hasHook = hookAnalysis.quality >= 60
  const hasBody = bodyAnalysis.quality >= 60
  const hasPayoff = payoffAnalysis.quality >= 60
  
  let structure: 'complete' | 'incomplete' | 'weak'
  if (hasHook && hasBody && hasPayoff) {
    structure = 'complete'
  } else if ((hasHook && hasBody) || (hasHook && hasPayoff) || (hasBody && hasPayoff)) {
    structure = 'incomplete'
  } else {
    structure = 'weak'
  }
  
  // Collect issues and suggestions
  if (!hasHook) {
    issues.push('Missing strong opening hook')
    suggestions.push('Add a question, surprise, or curiosity gap in first 2 seconds')
  }
  
  if (!hasBody) {
    issues.push('Insufficient body content')
    suggestions.push('Extend clip to include more context and development')
  }
  
  if (!hasPayoff) {
    issues.push('Missing satisfying conclusion')
    suggestions.push('End with a resolution, punchline, or emotional peak')
  }
  
  // Duration checks
  if (context.clip.duration < 15) {
    issues.push('Clip too short for complete structure')
    suggestions.push('Extend to at least 15 seconds')
  } else if (context.clip.duration > 60) {
    issues.push('Clip too long, may lose attention')
    suggestions.push('Trim to 30-45 seconds for optimal engagement')
  }
  
  return {
    hasHook,
    hasBody,
    hasPayoff,
    structure,
    hookQuality: hookAnalysis.quality,
    bodyQuality: bodyAnalysis.quality,
    payoffQuality: payoffAnalysis.quality,
    issues,
    suggestions,
    hookSegment: hookAnalysis.segment,
    bodySegment: bodyAnalysis.segment,
    payoffSegment: payoffAnalysis.segment
  }
}

/**
 * Analyze hook segment (first 2-3 seconds)
 */
function analyzeHookSegment(context: StructureContext): {
  quality: number
  segment?: { startSec: number; endSec: number; content: string }
} {
  const hookEndTime = Math.min(context.clip.startSec + 3, context.clip.endSec)
  
  // Get transcript in hook window
  const hookTranscript = context.transcript.filter(
    t => t.startSec >= context.clip.startSec && t.startSec < hookEndTime
  )
  
  if (hookTranscript.length === 0) {
    return { quality: 0 }
  }
  
  const hookContent = hookTranscript.map(t => t.text).join(' ')
  let quality = 50 // Base score
  
  // Check for detected hooks
  if (context.hooks) {
    const hooksInWindow = context.hooks.filter(
      h => h.startSec >= context.clip.startSec && h.startSec < hookEndTime
    )
    
    if (hooksInWindow.length > 0) {
      const bestHook = hooksInWindow.reduce((best, current) => 
        current.strength > best.strength ? current : best
      )
      quality = bestHook.strength
    }
  }
  
  // Check for hook patterns manually if no hooks detected
  if (quality < 70) {
    const hasQuestion = /\?/.test(hookContent) || /^(did you|have you|what if|why|how)/i.test(hookContent)
    const hasSurprise = /(couldn't believe|shocking|incredible|amazing)/i.test(hookContent)
    const hasCuriosity = /(secret|wait|watch|see this)/i.test(hookContent)
    
    if (hasQuestion) quality = Math.max(quality, 70)
    if (hasSurprise) quality = Math.max(quality, 75)
    if (hasCuriosity) quality = Math.max(quality, 80)
  }
  
  // Bonus for immediate engagement (content in first second)
  const immediateContent = hookTranscript.filter(t => t.startSec < context.clip.startSec + 1)
  if (immediateContent.length > 0 && immediateContent[0].text.trim().length > 0) {
    quality += 10
  }
  
  return {
    quality: Math.min(100, quality),
    segment: {
      startSec: context.clip.startSec,
      endSec: hookEndTime,
      content: hookContent
    }
  }
}

/**
 * Analyze body segment (middle content)
 */
function analyzeBodySegment(context: StructureContext): {
  quality: number
  segment?: { startSec: number; endSec: number; content: string }
} {
  const hookEndTime = context.clip.startSec + 3
  const payoffStartTime = context.clip.endSec - 3
  
  // Body is everything between hook and payoff
  if (payoffStartTime <= hookEndTime) {
    return { quality: 0 } // Clip too short for body
  }
  
  const bodyTranscript = context.transcript.filter(
    t => t.startSec >= hookEndTime && t.endSec <= payoffStartTime
  )
  
  if (bodyTranscript.length === 0) {
    return { quality: 20 }
  }
  
  const bodyContent = bodyTranscript.map(t => t.text).join(' ')
  const wordCount = bodyContent.split(/\s+/).length
  
  let quality = 50 // Base score
  
  // Score based on content length
  if (wordCount >= 20) {
    quality = 80
  } else if (wordCount >= 10) {
    quality = 65
  } else if (wordCount < 5) {
    quality = 30
  }
  
  // Check for emotional engagement in body
  if (context.emotions) {
    const bodyEmotions = context.emotions.filter(
      e => e.startSec >= hookEndTime && e.endSec <= payoffStartTime
    )
    
    if (bodyEmotions.length > 0) {
      const avgIntensity = bodyEmotions.reduce((sum, e) => sum + e.intensity, 0) / bodyEmotions.length
      if (avgIntensity > 60) {
        quality += 10
      }
    }
  }
  
  // Check for narrative development (multiple sentences)
  const sentenceCount = (bodyContent.match(/[.!?]/g) || []).length
  if (sentenceCount >= 2) {
    quality += 5
  }
  
  return {
    quality: Math.min(100, quality),
    segment: {
      startSec: hookEndTime,
      endSec: payoffStartTime,
      content: bodyContent
    }
  }
}

/**
 * Analyze payoff segment (last 2-3 seconds)
 */
function analyzePayoffSegment(context: StructureContext): {
  quality: number
  segment?: { startSec: number; endSec: number; content: string }
} {
  const payoffStartTime = Math.max(context.clip.endSec - 3, context.clip.startSec)
  
  const payoffTranscript = context.transcript.filter(
    t => t.startSec >= payoffStartTime && t.endSec <= context.clip.endSec
  )
  
  if (payoffTranscript.length === 0) {
    return { quality: 0 }
  }
  
  const payoffContent = payoffTranscript.map(t => t.text).join(' ')
  let quality = 50 // Base score
  
  // Check for completion indicators
  const hasEnding = /(done|finished|that's it|there you go|perfect|exactly)/i.test(payoffContent)
  const hasPunctuation = /[.!]$/.test(payoffContent.trim())
  const hasConclusion = /(so|therefore|thus|finally|in conclusion)/i.test(payoffContent)
  
  if (hasEnding) quality += 20
  if (hasPunctuation) quality += 15
  if (hasConclusion) quality += 10
  
  // Check for emotional payoff
  if (context.emotions) {
    const payoffEmotions = context.emotions.filter(
      e => e.startSec >= payoffStartTime && e.endSec <= context.clip.endSec
    )
    
    if (payoffEmotions.length > 0) {
      const maxIntensity = Math.max(...payoffEmotions.map(e => e.intensity))
      
      // High intensity at end = good payoff
      if (maxIntensity > 75) {
        quality += 20
      } else if (maxIntensity > 60) {
        quality += 10
      }
      
      // Check for emotional resolution (intensity decreasing)
      if (payoffEmotions.length >= 2) {
        const firstIntensity = payoffEmotions[0].intensity
        const lastIntensity = payoffEmotions[payoffEmotions.length - 1].intensity
        
        if (lastIntensity < firstIntensity - 10) {
          quality += 10 // Resolution detected
        }
      }
    }
  }
  
  return {
    quality: Math.min(100, quality),
    segment: {
      startSec: payoffStartTime,
      endSec: context.clip.endSec,
      content: payoffContent
    }
  }
}

/**
 * Suggest improvements for clip structure
 */
export function suggestStructureImprovements(structure: ClipStructure): string[] {
  const improvements: string[] = []
  
  if (structure.hookQuality < 70) {
    improvements.push('Strengthen opening: Start with a question, bold statement, or surprising fact')
    improvements.push('Consider using pattern: "Did you know..." or "Wait until you see..."')
  }
  
  if (structure.bodyQuality < 60) {
    improvements.push('Add more context and development in the middle section')
    improvements.push('Include 2-3 key points or story beats')
  }
  
  if (structure.payoffQuality < 60) {
    improvements.push('Add a clear conclusion or resolution')
    improvements.push('End with emotional peak, punchline, or call-to-action')
  }
  
  if (structure.structure === 'weak') {
    improvements.push('Consider finding a different clip with clearer narrative structure')
  }
  
  return improvements
}

/**
 * Calculate structure score (0-100)
 */
export function calculateStructureScore(structure: ClipStructure): number {
  // Weighted average of components
  const score = (
    structure.hookQuality * 0.4 +  // Hook is most important
    structure.bodyQuality * 0.35 + // Body is important for context
    structure.payoffQuality * 0.25 // Payoff completes the narrative
  )
  
  return Math.round(score)
}

/**
 * Check if clip meets minimum structure requirements
 */
export function meetsMinimumStructure(
  structure: ClipStructure,
  requirements: {
    minHookQuality?: number
    minBodyQuality?: number
    minPayoffQuality?: number
    requireComplete?: boolean
  } = {}
): { meets: boolean; reasons: string[] } {
  const reasons: string[] = []
  let meets = true
  
  const minHook = requirements.minHookQuality || 60
  const minBody = requirements.minBodyQuality || 50
  const minPayoff = requirements.minPayoffQuality || 50
  
  if (structure.hookQuality < minHook) {
    meets = false
    reasons.push(`Hook quality ${structure.hookQuality} below minimum ${minHook}`)
  }
  
  if (structure.bodyQuality < minBody) {
    meets = false
    reasons.push(`Body quality ${structure.bodyQuality} below minimum ${minBody}`)
  }
  
  if (structure.payoffQuality < minPayoff) {
    meets = false
    reasons.push(`Payoff quality ${structure.payoffQuality} below minimum ${minPayoff}`)
  }
  
  if (requirements.requireComplete && structure.structure !== 'complete') {
    meets = false
    reasons.push(`Structure is ${structure.structure}, not complete`)
  }
  
  return { meets, reasons }
}
