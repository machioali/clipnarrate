import { NextResponse } from 'next/server'
import { novaChatCompletion } from '@/lib/novaClient'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { prompt, context, provider = 'nova' } = body || {}
    const input = String(prompt || '').trim()
    const ctx = String(context || '')
    if (!input) return NextResponse.json({ error: 'Missing prompt' }, { status: 400 })

    if (provider === 'nova') {
      const messages = [
        {
          role: 'system' as const,
          content: 'You edit voiceover scripts. Fix grammar, timing, and clarity for polished narration. Respond with revised script plus short rationale bullets if helpful.',
        },
        {
          role: 'user' as const,
          content: ctx ? `Existing script:\n${ctx}\n\nRequest:\n${input}` : input,
        },
      ]

      try {
        const text = await novaChatCompletion({ messages })
        return NextResponse.json({ text })
      } catch (error: any) {
        console.error('Nova assist error:', error)
        return NextResponse.json({ error: error?.message || 'Nova assistant failed' }, { status: 500 })
      }
    }
    return NextResponse.json({ error: 'Unsupported provider' }, { status: 400 })
  } catch (e: any) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
}
