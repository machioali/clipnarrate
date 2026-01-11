import { NextResponse } from 'next/server'

// OpenAI predefined voices - based on their official documentation
const openaiVoices = [
  {
    voice_id: 'alloy',
    name: 'Alloy',
    description: 'Neutral, balanced voice suitable for general use',
    category: 'Neutral',
    language: 'en',
    tags: ['English', 'Neutral', 'Balanced']
  },
  {
    voice_id: 'echo',
    name: 'Echo',
    description: 'Slightly deeper, more resonant voice',
    category: 'Male',
    language: 'en',
    tags: ['English', 'Male', 'Deep']
  },
  {
    voice_id: 'fable',
    name: 'Fable',
    description: 'Expressive, storytelling voice with character',
    category: 'Character',
    language: 'en',
    tags: ['English', 'Character', 'Expressive']
  },
  {
    voice_id: 'onyx',
    name: 'Onyx',
    description: 'Deep, authoritative voice with presence',
    category: 'Male',
    language: 'en',
    tags: ['English', 'Male', 'Deep', 'Authoritative']
  },
  {
    voice_id: 'nova',
    name: 'Nova',
    description: 'Bright, energetic female voice',
    category: 'Female',
    language: 'en',
    tags: ['English', 'Female', 'Bright', 'Energetic']
  },
  {
    voice_id: 'shimmer',
    name: 'Shimmer',
    description: 'Soft, gentle voice with warmth',
    category: 'Female',
    language: 'en',
    tags: ['English', 'Female', 'Soft', 'Warm']
  }
]

export async function GET() {
  try {
    return NextResponse.json({
      voices: openaiVoices,
      provider: 'openai',
      total: openaiVoices.length
    })
  } catch (error: any) {
    console.error('OpenAI voices API error:', error)
    return NextResponse.json({ error: 'Failed to fetch OpenAI voices' }, { status: 500 })
  }
}
