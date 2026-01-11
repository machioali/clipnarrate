import { NextResponse } from 'next/server'
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { classifyContent } from '@/lib/contentClassifier'

export const maxDuration = 60

export async function POST(request: Request) {
  let projectIdForError: string | null = null
  
  try {
    const { projectId } = await request.json()
    projectIdForError = typeof projectId === 'string' ? projectId : null
    
    if (!projectId) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 })
    }

    const projectRef = doc(db, 'editorProjects', projectId)
    const projectSnap = await getDoc(projectRef)
    
    if (!projectSnap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    const project = projectSnap.data()
    
    // Ensure we have the required data
    const transcript = project.transcript || (project as Record<string, unknown>).transcriptPartial
    if (!transcript || !Array.isArray(transcript)) {
      return NextResponse.json({ error: 'Transcript not available' }, { status: 400 })
    }

    const videoMetadata = project.videoMetadata
    const audioMetadata = project.audioMetadata || (project as Record<string, unknown>).audioMetadataPartial
    const novaInsights = {
      motionScores: project.novaMotionScores,
      soundPeaks: project.novaSoundPeaks
    }

    console.log(`[classify-content] Classifying content for project ${projectId}`)

    // Run classification
    const classification = classifyContent({
      transcript,
      videoMetadata,
      audioMetadata,
      novaInsights
    })

    console.log(`[classify-content] Result: ${classification.type} (confidence: ${(classification.confidence * 100).toFixed(0)}%)`)
    console.log(`[classify-content] Reasoning: ${classification.reasoning}`)
    console.log(`[classify-content] Skip steps: ${classification.skipSteps.join(', ') || 'none'}`)

    // Update project with classification
    await updateDoc(projectRef, {
      contentClassification: classification,
      status: 'content_classified',
      updatedAt: serverTimestamp(),
      pipelineLock: null,
      lastStep: 'classify-content',
      lastError: null
    })

    return NextResponse.json({
      success: true,
      classification
    })

  } catch (error) {
    console.error('[classify-content] Error:', error)
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    
    try {
      if (projectIdForError) {
        const projectRef = doc(db, 'editorProjects', projectIdForError)
        await updateDoc(projectRef, {
          status: 'classification_failed',
          pipelineLock: null,
          updatedAt: serverTimestamp(),
          lastStep: 'classify-content',
          lastError: errorMessage
        })
      }
    } catch {
      // ignore
    }
    
    return NextResponse.json(
      { error: `Failed to classify content: ${errorMessage}` },
      { status: 500 }
    )
  }
}
