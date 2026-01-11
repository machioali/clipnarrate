import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { text, voice = 'alloy', model = 'tts-1', format = 'mp3' } = body || {}

    console.log('OpenAI TTS request:', { text, voice, model, format })

    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) {
      console.error('OpenAI API key not configured')
      return NextResponse.json({ error: 'OpenAI API key not configured' }, { status: 500 })
    }

    if (!text || typeof text !== 'string') {
      console.error('Invalid text:', text)
      return NextResponse.json({ error: 'Text is required and must be a string' }, { status: 400 })
    }

    // OpenAI TTS API call
    const response = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        input: text,
        voice,
        response_format: format,
      }),
    })

    console.log('OpenAI TTS response status:', response.status)
    console.log('OpenAI TTS response headers:', Object.fromEntries(response.headers.entries()))

    if (!response.ok) {
      const errorText = await response.text()
      console.error('OpenAI TTS error:', errorText)
      return NextResponse.json({ error: `Failed to generate speech with OpenAI: ${errorText}` }, { status: response.status })
    }

    // OpenAI returns the audio data directly
    const arrayBuffer = await response.arrayBuffer()
    console.log('OpenAI TTS audio buffer size:', arrayBuffer.byteLength)
    
    if (arrayBuffer.byteLength === 0) {
      return NextResponse.json({ error: 'No audio data received from OpenAI' }, { status: 500 })
    }

    const base64 = Buffer.from(arrayBuffer).toString('base64')
    const mimeType = format === 'wav' ? 'audio/wav' : 'audio/mpeg'

    const audioUrl = `data:${mimeType};base64,${base64}`
    console.log('OpenAI TTS generated audio URL length:', audioUrl.length)

    return NextResponse.json({ 
      url: audioUrl,
      provider: 'openai'
    })

  } catch (error: any) {
    console.error('OpenAI TTS API error:', error)
    return NextResponse.json({ error: `Internal server error: ${error.message}` }, { status: 500 })
  }
}
