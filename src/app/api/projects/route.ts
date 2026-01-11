import { NextResponse } from 'next/server';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase'; // Ensure you have firebase.ts exporting 'db'

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { prompt, videoUrl, preferredMode } = body as { prompt?: unknown; videoUrl?: unknown; preferredMode?: unknown };

    if (!prompt) {
      return NextResponse.json({ error: 'Prompt is required to create a project' }, { status: 400 });
    }

    const mode = preferredMode === 'heavy' ? 'heavy' : 'fast'

    const projectData = {
      prompt,
      videoUrl: typeof videoUrl === 'string' ? videoUrl : null,
      preferredMode: mode,
      generateRequested: mode === 'heavy',
      status: 'pending_creation',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const docRef = await addDoc(collection(db, 'editorProjects'), projectData);

    return NextResponse.json({ projectId: docRef.id }, { status: 201 });

  } catch (error) {
    console.error('Error creating new project:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: `Failed to create new project: ${errorMessage}` },
      { status: 500 }
    );
  }
}
