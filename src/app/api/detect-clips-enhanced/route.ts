import { NextResponse } from 'next/server'
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { detectHooks } from '@/lib/hookDetection'
import { findOptimalBoundaries, validateClipCompleteness } from '@/lib/boundaryDetection'
import { calculateClipScore, filterClipsByQuality } from '@/lib/clipScoring'
import { validateClipStructure, calculateStructureScore } from '@/lib/clipStructure'

export const maxDuration = 300

interface TranscriptSegment {
  text: string
  startSec: number
  endSec: number
}

interface EmotionEvent {
  startSec: number
  endSec: number
  emotion: string
  intensity: number
  strength?: number
}

interface EnhancedClip {
  startSec: number
  endSec: number
  duration: number
  score: number
  hookStrength: number
  structureScore: number
  confidence: number
  reasons: string[]
  strengths: string[]
  weaknesses: string[]
  recommendations: string[]
  transcript: string
  hasHook: boolean
  hasBody: boolean
  hasPayoff: boolean
  clipType: 'hook_driven' | 'emotional' | 'aesthetic' | 'narrative'
  expectation: string
  tier: 'A' | 'B' | 'C' | 'D'
  action: 'auto_generate' | 'generate_flagged' | 'preview_only' | 'drop'
  contextFlags: {
    isNonEnglish: boolean
    hasLyrics: boolean
  }
}

export async function POST(request: Request) {
  try {
    const { projectId } = await request.json()
    
    if (!projectId) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 })
    }

    console.log('[detect-clips-enhanced] Processing project:', projectId)

    const projectRef = doc(db, 'editorProjects', projectId)
    const projectSnap = await getDoc(projectRef)
    
    if (!projectSnap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    const project = projectSnap.data()
    const transcript = project.transcript as TranscriptSegment[] | undefined
    const videoMetadata = project.videoMetadata as Record<string, unknown> | undefined
    const audioMetadata = project.audioMetadata as Record<string, unknown> | undefined
    const userPrompt = project.prompt as string | undefined
    const clipIntent = project.clipIntent as string | undefined
    const combinedPrompt = [userPrompt, clipIntent].map((s) => (typeof s === 'string' ? s.trim() : '')).filter(Boolean).join(' | ') || undefined

    if (!transcript || !Array.isArray(transcript)) {
      return NextResponse.json({ error: 'Missing transcript' }, { status: 400 })
    }

    // Step 1: Detect hooks using advanced system
    console.log('[detect-clips-enhanced] Step 1: Detecting hooks...')
    const hookAnalysis = detectHooks(transcript, combinedPrompt)
    console.log(`[detect-clips-enhanced] Found ${hookAnalysis.hooks.length} hooks, opening strength: ${hookAnalysis.openingHookStrength}`)

    // Step 2: Get emotion data
    const emotions: EmotionEvent[] = []
    if (project.unifiedEmotionTimeline && Array.isArray(project.unifiedEmotionTimeline)) {
      for (const e of project.unifiedEmotionTimeline) {
        if (e && typeof e === 'object') {
          const event = e as Record<string, unknown>
          emotions.push({
            startSec: typeof event.startSec === 'number' ? event.startSec : 0,
            endSec: typeof event.endSec === 'number' ? event.endSec : 0,
            emotion: typeof event.emotion === 'string' ? event.emotion : 'neutral',
            intensity: typeof event.strength === 'number' ? event.strength : 50
          })
        }
      }
    }
    console.log(`[detect-clips-enhanced] Loaded ${emotions.length} emotion events`)

    // Step 3: Get motion and audio data
    const motionScores = videoMetadata?.motionScores as number[] | undefined || []
    const sceneChanges = videoMetadata?.sceneChanges as number[] | undefined || []
    const soundPeaks = audioMetadata?.soundPeaksSec as number[] | undefined || []
    
    console.log(`[detect-clips-enhanced] Motion scores: ${motionScores.length}, Scene changes: ${sceneChanges.length}, Sound peaks: ${soundPeaks.length}`)

    // Step 4: Identify candidate clip regions based on hooks and signals
    const candidateRegions: Array<{ startSec: number; endSec: number; reason: string }> = []

    // Add regions around strong hooks
    for (const hook of hookAnalysis.hooks) {
      if (hook.strength >= 70) {
        candidateRegions.push({
          startSec: Math.max(0, hook.startSec - 2),
          endSec: Math.min(transcript[transcript.length - 1]?.endSec || 60, hook.endSec + 25),
          reason: `Strong ${hook.type} hook`
        })
      }
    }

    // Add regions around high emotion
    for (const emotion of emotions) {
      if (emotion.intensity >= 75) {
        candidateRegions.push({
          startSec: Math.max(0, emotion.startSec - 3),
          endSec: Math.min(transcript[transcript.length - 1]?.endSec || 60, emotion.endSec + 20),
          reason: `High ${emotion.emotion} intensity`
        })
      }
    }

    // Add regions around scene changes with sound peaks
    for (const sceneChange of sceneChanges) {
      const nearbySound = soundPeaks.some(peak => Math.abs(peak - sceneChange) < 2)
      if (nearbySound) {
        candidateRegions.push({
          startSec: Math.max(0, sceneChange - 2),
          endSec: Math.min(transcript[transcript.length - 1]?.endSec || 60, sceneChange + 25),
          reason: 'Scene change with audio peak'
        })
      }
    }

    console.log(`[detect-clips-enhanced] Identified ${candidateRegions.length} candidate regions`)

    // Step 5: For each candidate region, find optimal boundaries
    const enhancedClips: EnhancedClip[] = []

    for (const region of candidateRegions) {
      try {
        // Find optimal boundaries
        const boundaries = findOptimalBoundaries(
          region.startSec,
          region.endSec,
          {
            transcript,
            hooks: hookAnalysis.hooks,
            emotions,
            sceneChanges,
            audioBeats: soundPeaks,
            silences: [] // TODO: Add silence detection
          },
          {
            searchWindowSec: 3,
            minClipDuration: 15,
            maxClipDuration: 45
          }
        )

        if (!boundaries.bestStart || !boundaries.bestEnd) {
          console.log('[detect-clips-enhanced] No valid boundaries found for region')
          continue
        }

        const startSec = boundaries.bestStart.timestamp
        const endSec = boundaries.bestEnd.timestamp
        const duration = endSec - startSec

        // Validate completeness
        const completeness = validateClipCompleteness(startSec, endSec, transcript)
        if (!completeness.complete) {
          console.log(`[detect-clips-enhanced] Clip incomplete: ${completeness.issues.join(', ')}`)
          continue
        }

        // Get clip transcript
        const clipTranscript = transcript
          .filter(t => t.startSec >= startSec && t.endSec <= endSec)
          .map(t => t.text)
          .join(' ')

        // Validate structure
        const structure = validateClipStructure({
          clip: { startSec, endSec, duration },
          transcript,
          hooks: hookAnalysis.hooks,
          emotions
        })

        const structureScore = calculateStructureScore(structure)

        // Calculate comprehensive score
        const clipScore = calculateClipScore({
          clip: { startSec, endSec, duration, transcript: clipTranscript },
          hooks: hookAnalysis.hooks.filter(h => h.startSec >= startSec && h.endSec <= endSec),
          emotions: emotions.filter(e => e.startSec >= startSec && e.endSec <= endSec),
          motion: motionScores.slice(Math.floor(startSec), Math.ceil(endSec)).map((intensity, idx) => ({
            intensity,
            type: intensity > 50 ? 'dynamic' : 'static'
          })),
          audio: {
            hasMusic: false, // TODO: Detect music
            hasSpeech: clipTranscript.length > 20,
            avgVolume: 0.5,
            peakCount: soundPeaks.filter(p => p >= startSec && p <= endSec).length
          },
          structure: {
            hasHook: structure.hasHook,
            hasBody: structure.hasBody,
            hasPayoff: structure.hasPayoff
          },
          userPrompt: combinedPrompt
        })

        // Context-aware score threshold
        // Detect if content is non-English or has lyrics/music
        const hasLyrics = clipTranscript.match(/\b(verse|chorus|bridge|lyrics|singing)\b/i) !== null;
        const isNonEnglish = clipTranscript.match(/[а-яА-Я\u4e00-\u9fff\u3040-\u309f\u30a0-\u30ff]/u) !== null;
        
        // Tiered scoring system
        let tier: 'A' | 'B' | 'C' | 'D';
        let action: 'auto_generate' | 'generate_flagged' | 'preview_only' | 'drop';
        
        if (clipScore.overallScore >= 70) {
          tier = 'A';
          action = 'auto_generate';
        } else if (clipScore.overallScore >= 55) {
          tier = 'B';
          action = 'generate_flagged';
        } else if (clipScore.overallScore >= 40) {
          tier = 'C';
          action = 'preview_only';
        } else {
          tier = 'D';
          action = 'drop';
        }
        
        // Only keep clips tier C and above (drop tier D)
        if (tier !== 'D') {
          // Determine clip type based on what's driving the quality
          let clipType: 'hook_driven' | 'emotional' | 'aesthetic' | 'narrative' = 'narrative';
          let expectation = 'complete_story';
          
          if (clipScore.hookStrength >= 70) {
            clipType = 'hook_driven';
            expectation = 'viral_engagement';
          } else if (clipScore.emotionalEngagement >= 70) {
            clipType = 'emotional';
            expectation = 'aesthetic_engagement';
          } else if (clipScore.visualInterest >= 70) {
            clipType = 'aesthetic';
            expectation = 'visual_appeal';
          }
          
          enhancedClips.push({
            startSec,
            endSec,
            duration,
            score: clipScore.overallScore,
            hookStrength: clipScore.hookStrength,
            structureScore,
            confidence: clipScore.confidence,
            reasons: [region.reason, ...clipScore.strengths],
            strengths: clipScore.strengths,
            weaknesses: clipScore.weaknesses,
            recommendations: clipScore.recommendations,
            transcript: clipTranscript,
            hasHook: structure.hasHook,
            hasBody: structure.hasBody,
            hasPayoff: structure.hasPayoff,
            clipType,
            expectation,
            tier,
            action,
            contextFlags: {
              isNonEnglish,
              hasLyrics
            }
          })
        }
      } catch (error) {
        console.error('[detect-clips-enhanced] Error processing region:', error)
        continue
      }
    }

    console.log(`[detect-clips-enhanced] Generated ${enhancedClips.length} enhanced clips`)

    // Step 6: Sort by score and remove overlaps
    enhancedClips.sort((a, b) => b.score - a.score)
    
    const finalClips = removeOverlappingClips(enhancedClips)
    
    console.log(`[detect-clips-enhanced] Final ${finalClips.length} non-overlapping clips`)

    // Step 7: Convert to structured format for pipeline
    const structuredClips = finalClips.map(clip => ({
      startSec: clip.startSec,
      endSec: clip.endSec,
      preliminaryScore: clip.score,
      reasons: clip.reasons,
      signals: {
        motionPeak: false,
        soundPeak: soundPeaks.some(p => p >= clip.startSec && p <= clip.endSec),
        emotion: emotions.find(e => e.startSec >= clip.startSec && e.endSec <= clip.endSec)?.emotion || null,
        sceneChange: sceneChanges.some(s => s >= clip.startSec && s <= clip.endSec)
      },
      // Enhanced metadata
      hookStrength: clip.hookStrength,
      structureScore: clip.structureScore,
      confidence: clip.confidence,
      hasHook: clip.hasHook,
      hasBody: clip.hasBody,
      hasPayoff: clip.hasPayoff,
      transcriptSnippet: clip.transcript.slice(0, 100),
      keywords: extractKeywords(clip.transcript),
      sceneContext: clip.startSec < 10 ? 'opening' : clip.endSec > (transcript[transcript.length - 1]?.endSec || 60) - 10 ? 'closing' : 'middle',
      emotionTags: emotions.filter(e => e.startSec >= clip.startSec && e.endSec <= clip.endSec).map(e => e.emotion),
      audioStats: {
        peakCount: soundPeaks.filter(p => p >= clip.startSec && p <= clip.endSec).length,
        avgPeak: 0.5
      },
      motionStats: {
        avg: motionScores.slice(Math.floor(clip.startSec), Math.ceil(clip.endSec)).reduce((a, b) => a + b, 0) / Math.max(1, Math.ceil(clip.endSec) - Math.floor(clip.startSec)),
        max: Math.max(...motionScores.slice(Math.floor(clip.startSec), Math.ceil(clip.endSec)), 0),
        trend: 'stable'
      }
    }))

    // Update project with enhanced clips
    await updateDoc(projectRef, {
      structuredClips,
      candidateClips: structuredClips, // For backward compatibility
      status: 'clips_detected',
      hookAnalysis: {
        totalHooks: hookAnalysis.hooks.length,
        openingHookStrength: hookAnalysis.openingHookStrength,
        bestHook: hookAnalysis.bestHook
      },
      clipDetectionMethod: 'enhanced_v2',
      updatedAt: serverTimestamp(),
      lastStep: 'detect-clips-enhanced',
      lastError: null
    })

    return NextResponse.json({
      success: true,
      structuredClips,
      summary: {
        totalClips: structuredClips.length,
        avgScore: structuredClips.reduce((sum, c) => sum + c.preliminaryScore, 0) / Math.max(1, structuredClips.length),
        hooksDetected: hookAnalysis.hooks.length,
        openingHookStrength: hookAnalysis.openingHookStrength
      }
    })

  } catch (error) {
    console.error('[detect-clips-enhanced] Error:', error)
    return NextResponse.json(
      { 
        error: 'Failed to detect enhanced clips',
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}

function removeOverlappingClips(clips: EnhancedClip[]): EnhancedClip[] {
  const result: EnhancedClip[] = []
  
  for (const clip of clips) {
    const hasOverlap = result.some(existing => {
      const overlapStart = Math.max(existing.startSec, clip.startSec)
      const overlapEnd = Math.min(existing.endSec, clip.endSec)
      const overlapDuration = Math.max(0, overlapEnd - overlapStart)
      const minDuration = Math.min(existing.duration, clip.duration)
      
      // Consider it overlapping if more than 50% overlap
      return overlapDuration > minDuration * 0.5
    })
    
    if (!hasOverlap) {
      result.push(clip)
    }
  }
  
  return result
}

function extractKeywords(text: string): string[] {
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be',
    'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will',
    'would', 'could', 'should', 'may', 'might', 'must', 'can'
  ])
  
  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 3 && !stopWords.has(word))
  
  const wordFreq = new Map<string, number>()
  for (const word of words) {
    wordFreq.set(word, (wordFreq.get(word) || 0) + 1)
  }
  
  return Array.from(wordFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word)
}
