import { NextResponse } from 'next/server'

import { novaChatCompletion } from '@/lib/novaClient'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { prompt } = body

    if (!prompt || typeof prompt !== 'string') {
      return NextResponse.json(
        { error: 'No prompt provided' },
        { status: 400 }
      )
    }

    const systemPrompt = `You are an expert video editor and content strategist. 
The user has written a brief description for a video commentary clip they want to create.
Your job is to refine and enhance their prompt to be more specific, actionable, and compelling for AI video generation.

Original prompt: "${prompt}"

Please enhance this prompt by:
1. Adding specific visual details or effects they might want
2. Suggesting tone and pacing improvements
3. Including any technical specifications (aspect ratio, duration hints)
4. Making it more vivid and descriptive

Return ONLY the enhanced prompt text, nothing else. Keep it concise but detailed.`

    const enhanced = await novaChatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt },
      ],
    })

    return NextResponse.json({ enhanced, provider: 'nova' })
  } catch (error) {
    console.error('Error in enhance-prompt API:', error)
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json(
      { error: `Failed to enhance prompt: ${errorMessage}` },
      { status: 500 }
    )
  }
}
