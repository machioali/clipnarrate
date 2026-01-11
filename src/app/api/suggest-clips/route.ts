import { NextRequest, NextResponse } from 'next/server'
import { pickTopClips, TranscriptSegment } from '@/lib/clipSelection'

export type SuggestClipsRequestBody = {
  segments: TranscriptSegment[]
  minClipSec?: number
  maxClipSec?: number
  maxClips?: number
}

export type SuggestClipsResponse = {
  success: true
  clips: {
    startSec: number
    endSec: number
    reason: string
  }[]
} | {
  success: false
  message: string
}

export async function POST(req: NextRequest) {
  let body: SuggestClipsRequestBody | null = null

  try {
    body = await req.json()
  } catch {
    return NextResponse.json<SuggestClipsResponse>(
      { success: false, message: 'Invalid JSON body.' },
      { status: 400 },
    )
  }

  if (!body || !Array.isArray(body.segments) || body.segments.length === 0) {
    return NextResponse.json<SuggestClipsResponse>(
      { success: false, message: 'Missing or empty "segments" array.' },
      { status: 400 },
    )
  }

  const normalizedSegments: TranscriptSegment[] = body.segments
    .map((s) => ({
      startSec: Number(s.startSec),
      endSec: Number(s.endSec),
      text: typeof s.text === 'string' ? s.text : '',
    }))
    .filter((s) => Number.isFinite(s.startSec) && Number.isFinite(s.endSec) && s.endSec > s.startSec)
    .sort((a, b) => a.startSec - b.startSec)

  if (!normalizedSegments.length) {
    return NextResponse.json<SuggestClipsResponse>(
      { success: false, message: 'No valid segments after normalization.' },
      { status: 400 },
    )
  }

  const suggestions = pickTopClips(normalizedSegments, {
    minClipSec: body.minClipSec,
    maxClipSec: body.maxClipSec,
    maxClips: body.maxClips,
  })

  return NextResponse.json<SuggestClipsResponse>(
    {
      success: true,
      clips: suggestions.map((c) => ({
        startSec: c.startSec,
        endSec: c.endSec,
        reason: c.reason,
      })),
    },
    { status: 200 },
  )
}

