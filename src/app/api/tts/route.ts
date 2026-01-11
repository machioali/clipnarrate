import { NextResponse } from 'next/server'

// Utility: generate a tiny WAV file (mono, 16-bit PCM) with a simple tone as a placeholder
function generateWavPlaceholder(seconds = 2, hz = 440) {
  const sampleRate = 22050
  const length = Math.max(1, Math.floor(seconds * sampleRate))
  const amplitude = 0.25 * 0x7fff
  const headerSize = 44
  const dataSize = length * 2 // 16-bit mono
  const buffer = new ArrayBuffer(headerSize + dataSize)
  const view = new DataView(buffer)

  // RIFF header
  let offset = 0
  const writeString = (s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i))
    offset += s.length
  }
  const write32 = (v: number) => { view.setUint32(offset, v, true); offset += 4 }
  const write16 = (v: number) => { view.setUint16(offset, v, true); offset += 2 }

  writeString('RIFF')
  write32(36 + dataSize)
  writeString('WAVE')
  writeString('fmt ')
  write32(16) // PCM chunk size
  write16(1) // PCM
  write16(1) // mono
  write32(sampleRate)
  write32(sampleRate * 2) // byte rate
  write16(2) // block align
  write16(16) // bits per sample
  writeString('data')
  write32(dataSize)

  // Sine wave samples
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate
    const sample = Math.sin(2 * Math.PI * hz * t)
    view.setInt16(headerSize + i * 2, (sample * amplitude) | 0, true)
  }

  // Convert to base64 data URL
  const bytes = Buffer.from(buffer)
  const b64 = bytes.toString('base64')
  return `data:audio/wav;base64,${b64}`
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { text, voice, rate = 1, pitch = 0, format = 'mp3', provider, voiceId: requestedVoiceId } = body || {}

    // Providers
    const elevenKey = process.env.ELEVENLABS_API_KEY
    const minimaxKey = process.env.MINIMAX_API_KEY
    const voiceId = (typeof requestedVoiceId === 'string' && requestedVoiceId.trim())
      ? requestedVoiceId.trim()
      : (process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM')
    const openaiKey = process.env.OPENAI_API_KEY
    const googleKey = process.env.GOOGLE_TTS_API_KEY

    // OpenAI
    if ((provider === 'openai' || (!provider && openaiKey)) && openaiKey && provider !== 'placeholder') {
      try {
        const endpoint = 'https://api.openai.com/v1/audio/speech'
        const openaiVoiceId = requestedVoiceId || 'alloy'
        const payload = {
          model: 'tts-1',
          input: String(text || 'Hello from ClipNarrate'),
          voice: openaiVoiceId,
          response_format: format === 'wav' ? 'wav' : 'mp3',
        }
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openaiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          const errText = await res.text()
          console.error('OpenAI error:', errText)
          // fall through to placeholder
        } else {
          const arrayBuf = await res.arrayBuffer()
          if (arrayBuf.byteLength === 0) {
            console.error('No audio data received from OpenAI')
            // fall through to placeholder
          } else {
            const b64 = Buffer.from(arrayBuf).toString('base64')
            const mimeType = format === 'wav' ? 'audio/wav' : 'audio/mpeg'
            return NextResponse.json({ url: `data:${mimeType};base64,${b64}`, provider: 'openai' })
          }
        }
      } catch (e) {
        console.error('OpenAI call failed, using placeholder', e)
      }
    }

    // MiniMax (Free Tier)
    if ((provider === 'minimax' || (!provider && minimaxKey)) && minimaxKey && provider !== 'placeholder') {
      try {
        const endpoint = 'https://api.minimax.chat/v1/t2a_v2'
        const minimaxVoiceId = requestedVoiceId || 'English_Trustworth_Man'
        const payload = {
          model: 'speech-2.6-turbo',
          text: String(text || 'Hello from ClipNarrate'),
          voice_setting: {
            voice_id: minimaxVoiceId,
            speed: 1.0,
            pitch: 0,
            emotion: 'neutral',
          },
          audio_settings: {
            sample_rate: 24000,
            format: format === 'wav' ? 'wav' : 'mp3',
            bitrate: 128000,
            channel: 1,
          },
        }
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${minimaxKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          const errText = await res.text()
          console.error('MiniMax error:', errText)
          // fall through to placeholder
        } else {
          const responseData = await res.json()
          console.log('MiniMax TTS response:', responseData)
          
          // MiniMax returns audio data as hex string in response.data.audio
          if (responseData?.data?.audio) {
            const audioHex = responseData.data.audio
            const audioBuffer = Buffer.from(audioHex, 'hex')
            
            if (audioBuffer.length > 0) {
              const b64 = audioBuffer.toString('base64')
              const mimeType = format === 'wav' ? 'audio/wav' : 'audio/mpeg'
              return NextResponse.json({ url: `data:${mimeType};base64,${b64}`, provider: 'minimax' })
            }
          }
          console.error('No valid audio data from MiniMax response')
          // fall through to placeholder
        }
      } catch (e) {
        console.error('MiniMax call failed, using placeholder', e)
      }
    }

    // ElevenLabs
    if ((provider === 'elevenlabs' || (!provider && elevenKey)) && elevenKey && provider !== 'placeholder') {
      try {
        const endpoint = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`
        const wantsWav = format === 'wav'
        const payload = {
          text: String(text || 'Hello from ClipNarrate'),
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.0,
            use_speaker_boost: true,
          },
        }
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'xi-api-key': elevenKey,
            'Content-Type': 'application/json',
            'Accept': wantsWav ? 'audio/wav' : 'audio/mpeg',
          },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          const errText = await res.text()
          console.error('ElevenLabs error:', errText)
          // fall through to placeholder
        } else {
          const arrayBuf = await res.arrayBuffer()
          const b64 = Buffer.from(arrayBuf).toString('base64')
          const preferredMime = wantsWav ? 'audio/wav' : 'audio/mpeg'
          return NextResponse.json({ url: `data:${preferredMime};base64,${b64}` })
        }
      } catch (e) {
        console.error('ElevenLabs call failed, using placeholder', e)
      }

    }

    // OpenAI TTS (audio.speech)
    if ((provider === 'openai') && openaiKey) {
      try {
        const endpoint = 'https://api.openai.com/v1/audio/speech'
        const mime = format === 'wav' ? 'audio/wav' : 'audio/mpeg'
        const model = 'tts-1'
        const voiceName = 'alloy' // map presets later if desired
        const payload = {
          model,
          voice: voiceName,
          input: String(text || 'Hello from ClipNarrate'),
          response_format: format === 'wav' ? 'wav' : 'mp3',
          speed: rate,
        }
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openaiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          const errText = await res.text()
          console.error('OpenAI TTS error:', errText)
        } else {
          const arrayBuf = await res.arrayBuffer()
          const b64 = Buffer.from(arrayBuf).toString('base64')
          return NextResponse.json({ url: `data:${mime};base64,${b64}` })
        }
      } catch (e) {
        console.error('OpenAI TTS failed', e)
      }
    }

    // Google Cloud Text-to-Speech (REST)
    if ((provider === 'google') && googleKey) {
      try {
        const endpoint = 'https://texttospeech.googleapis.com/v1/text:synthesize'
        const reqBody = {
          input: { text: String(text || 'Hello from ClipNarrate') },
          // Basic English voice; map presets later.
          voice: { languageCode: 'en-US', name: 'en-US-Neural2-C' },
          audioConfig: { audioEncoding: format === 'wav' ? 'LINEAR16' : 'MP3', speakingRate: rate },
        }
        const res = await fetch(`${endpoint}?key=${googleKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(reqBody),
        })
        if (!res.ok) {
          const errText = await res.text()
          console.error('Google TTS error:', errText)
        } else {
          const data = await res.json() as { audioContent?: string }
          if (data.audioContent) {
            const mime = format === 'wav' ? 'audio/wav' : 'audio/mpeg'
            return NextResponse.json({ url: `data:${mime};base64,${data.audioContent}` })
          }
        }
      } catch (e) {
        console.error('Google TTS failed', e)
      }
    }

    // Fallback placeholder audio if provider not configured or failed
    const url = generateWavPlaceholder(2, 420)
    return NextResponse.json({ url })
  } catch (e: any) {
    console.error('/api/tts error', e)
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
}
