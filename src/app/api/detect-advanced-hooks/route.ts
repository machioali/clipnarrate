import { NextRequest, NextResponse } from 'next/server'
import { detectHooks, type HookAnalysis } from '@/lib/hookDetection'

export const maxDuration = 60

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { transcript, userPrompt } = body

    if (!transcript || !Array.isArray(transcript)) {
      return NextResponse.json(
        { error: 'Missing or invalid transcript array' },
        { status: 400 }
      )
    }

    console.log('[detect-advanced-hooks] Analyzing transcript with', transcript.length, 'segments')

    // Detect hooks using advanced system
    const hookAnalysis: HookAnalysis = detectHooks(transcript, userPrompt)

    console.log('[detect-advanced-hooks] Found', hookAnalysis.hooks.length, 'hooks')
    console.log('[detect-advanced-hooks] Opening hook strength:', hookAnalysis.openingHookStrength)
    console.log('[detect-advanced-hooks] Best hook:', hookAnalysis.bestHook?.type, 'at', hookAnalysis.bestHook?.startSec, 's')

    return NextResponse.json({
      success: true,
      hookAnalysis,
      summary: {
        totalHooks: hookAnalysis.hooks.length,
        openingHookStrength: hookAnalysis.openingHookStrength,
        midVideoHookCount: hookAnalysis.midVideoHooks.length,
        bestHookType: hookAnalysis.bestHook?.type || null,
        bestHookStrength: hookAnalysis.bestHook?.strength || 0
      }
    })
  } catch (error) {
    console.error('[detect-advanced-hooks] Error:', error)
    return NextResponse.json(
      { 
        error: 'Failed to detect hooks',
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}
