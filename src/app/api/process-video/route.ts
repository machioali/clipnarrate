import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, addDoc, doc, updateDoc } from 'firebase/firestore';
import { Project, Clip } from '@/types/project'; // Import Clip interface

// Simulate a delay to mimic processing time
const simulateDelay = (ms: number) => new Promise(res => setTimeout(res, ms));

// Placeholder function to simulate video and audio analysis
function simulateVideoAnalysis(): Project['analysisData'] {
  const videoDuration = Math.floor(Math.random() * (60 * 10 - 60 * 2) + 60 * 2); // 2 to 10 minutes
  const sceneChanges = Array.from({ length: Math.floor(videoDuration / 30) }).map((_, i) => (i + 1) * 30); // Every 30 seconds
  
  const motionScores = Array.from({ length: Math.floor(videoDuration / 5) }).map((_, i) => ({
    timestamp: i * 5,
    score: parseFloat((Math.random()).toFixed(2)),
  }));

  const audioTranscript = [
    { text: 'Hello, and welcome to the channel!', start: 0, end: 4 },
    { text: 'Today we are going to talk about something very exciting.', start: 5, end: 10 },
    { text: 'Make sure to like and subscribe for more content!', start: Math.max(0, videoDuration - 5), end: videoDuration },
  ];

  return {
    sceneChanges,
    motionScores,
    audioTranscript,
  };
}

// Placeholder function to simulate candidate clip detection
function simulateCandidateClipDetection(analysisData: Project['analysisData']): Exclude<Project['candidateClips'], undefined> {
  const candidateClips: Exclude<Project['candidateClips'], undefined> = [];
  if (!analysisData) return [];

  const inferredDuration = analysisData.audioTranscript.length
    ? Math.max(...analysisData.audioTranscript.map((t) => t.end))
    : (analysisData.sceneChanges[analysisData.sceneChanges.length - 1] ?? 0)

  // Example: create a few clips based on scene changes or random intervals
  for (let i = 0; i < Math.min(analysisData.sceneChanges.length - 1, 3); i++) { // Generate up to 3 clips
    const startTime = analysisData.sceneChanges[i];
    const endTime = analysisData.sceneChanges[i + 1] || startTime + 30; // 30 seconds or until next scene
    candidateClips.push({
      id: `clip-${Date.now()}-${i}`,
      startTime,
      endTime: Math.min(endTime, inferredDuration),
      preliminaryScore: parseFloat((Math.random() * 0.5 + 0.5).toFixed(2)), // Score between 0.5 and 1.0
      metadata: {
        source: 'simulated-detection',
        keywords: analysisData.audioTranscript.filter(
          (t) => t.start >= startTime && t.end <= endTime
        ).map((t) => t.text.split(' ').slice(0, 2).join(' ')),
      },
    });
  }
  return candidateClips;
}

// Placeholder function to simulate AI scoring and matching
function simulateAIScoringAndMatching(candidateClips: Exclude<Project['candidateClips'], undefined>, prompt: string, videoUrl: string): Clip[] {
  return candidateClips.map(candidate => {
    const duration = candidate.endTime - candidate.startTime;
    const title = `AI-Generated Clip: ${prompt.substring(0, 20)}... (${duration}s)`;
    const finalScore = parseFloat((candidate.preliminaryScore * 0.8 + Math.random() * 0.2).toFixed(2)); // Adjust score
    const enhancementRecommendations = ['add dynamic captions', 'use zoom effects', 'background music'];

    return {
      id: candidate.id,
      projectId: '', // Will be set later
      title,
      duration,
      platform: ['YouTube Shorts', 'TikTok', 'Reels'][Math.floor(Math.random() * 3)] as Clip['platform'],
      videoUrl: videoUrl, // For simulation, using original video URL
      thumbnailUrl: `https://picsum.photos/seed/${candidate.id}/300/500`, // Placeholder thumbnail
      finalScore,
      enhancementRecommendations,
    };
  });
}

// Placeholder function to simulate clip styling and enhancement
function simulateClipStylingAndEnhancement(finalClips: Clip[]) {
  return finalClips.map(clip => ({
    ...clip,
    // In a real scenario, this would involve video rendering/editing
    // For simulation, we just mark it as "processed" and maybe add a dummy render URL
    renderStatus: 'rendered',
    renderedVideoUrl: `https://example.com/rendered/${clip.id}.mp4`,
  }));
}


export async function POST(req: NextRequest) {
  try {
    const { videoUrl, prompt } = await req.json();

    if (!videoUrl || !prompt) {
      return NextResponse.json(
        { message: 'Missing videoUrl or prompt' },
        { status: 400 }
      );
    }

    const userId = 'simulated-user-id'; 

    const newProject: Omit<Project, 'id'> = {
      userId,
      videoUrl,
      prompt,
      status: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const docRef = await addDoc(collection(db, 'projects'), newProject);
    const projectId = docRef.id;

    // Simulate video analysis
    await simulateDelay(2000);
    const analysisData = simulateVideoAnalysis();

    await updateDoc(doc(db, 'projects', projectId), {
      status: 'analyzing',
      analysisData: analysisData,
      updatedAt: new Date().toISOString(),
    });

    // Simulate candidate clip detection
    await simulateDelay(1500);
    const candidateClips = simulateCandidateClipDetection(analysisData);

    await updateDoc(doc(db, 'projects', projectId), {
      status: 'clips-detected',
      candidateClips: candidateClips,
      updatedAt: new Date().toISOString(),
    });

    // Simulate AI Scoring & Matching
    await simulateDelay(2500);
    const finalClips = simulateAIScoringAndMatching(candidateClips, prompt, videoUrl).map(clip => ({
      ...clip,
      projectId: projectId,
    }));

    await updateDoc(doc(db, 'projects', projectId), {
      status: 'scored',
      finalClips: finalClips,
      updatedAt: new Date().toISOString(),
    });

    // Simulate Clip Styling / Enhancement
    await simulateDelay(3000); // Simulate processing time
    const styledClips = simulateClipStylingAndEnhancement(finalClips);

    // Update the project document with styled clips and change status to completed
    await updateDoc(doc(db, 'projects', projectId), {
      status: 'completed',
      finalClips: styledClips, // Update finalClips with styled version
      updatedAt: new Date().toISOString(),
    });


    return NextResponse.json({ projectId, message: 'Project creation initiated, analysis, candidate clip detection, AI scoring, and styling simulated' }, { status: 202 });
  } catch (error) {
    console.error('Error processing video:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}
