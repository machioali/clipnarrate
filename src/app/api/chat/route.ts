import { NextResponse } from 'next/server';

import { novaChatCompletion } from '@/lib/novaClient'

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { content } = body;

    if (!content) {
      return NextResponse.json({ error: 'No content provided' }, { status: 400 });
    }

    const reply = await novaChatCompletion({
      messages: [{ role: 'user', content: String(content) }],
    })

    return NextResponse.json({ reply, provider: 'nova' });
  } catch (error) {
    console.error('Error in chat API:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: `Failed to get reply: ${errorMessage}` },
      { status: 500 }
    );
  }
}

