import { NextResponse } from 'next/server'

const ELEVEN_BASE_URL = 'https://api.elevenlabs.io/v1'

export async function GET() {
  const apiKey = process.env.ELEVENLABS_API_KEY

  if (!apiKey) {
    return NextResponse.json({ voices: [], metadata: null })
  }

  try {
    const response = await fetch(`${ELEVEN_BASE_URL}/voices`, {
      headers: {
        'xi-api-key': apiKey,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error('Failed to load ElevenLabs voices:', errorText)
      
      // Handle specific permission error
      if (response.status === 401 && errorText.includes('voices_read')) {
        return NextResponse.json({ 
          voices: [], 
          metadata: null, 
          error: 'API key missing voices_read permission. Please update your ElevenLabs API key to include voice catalog access.' 
        }, { status: response.status })
      }
      
      return NextResponse.json({ error: 'Failed to load ElevenLabs voices' }, { status: response.status })
    }

    const data = await response.json() as { voices?: unknown; metadata?: unknown }
    return NextResponse.json({ voices: data.voices ?? [], metadata: data.metadata ?? null })
  } catch (error) {
    console.error('Error fetching ElevenLabs voices:', error)
    // Graceful fallback for network/connectivity issues
    if (error instanceof Error && (error.name === 'AbortError' || error.message.includes('ENOTFOUND') || error.message.includes('timeout') || 
        (error as any).cause?.message?.includes('ENOTFOUND'))) {
      return NextResponse.json({ 
        voices: [], 
        metadata: null, 
        error: 'Unable to reach ElevenLabs API. Please check your internet connection or try again later.' 
      })
    }
    return NextResponse.json({ error: 'Failed to load ElevenLabs voices' }, { status: 500 })
  }
}
