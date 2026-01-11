import { NextResponse } from 'next/server'

export async function POST() {
  console.warn('[nova-ultra-fast-clips] Deprecated endpoint called. Use /api/nova-clip-detection instead.')
  return NextResponse.json(
    {
      error: 'This endpoint is deprecated. Use /api/nova-clip-detection for Ultra Fast mode.',
    },
    { status: 410 },
  )
}
