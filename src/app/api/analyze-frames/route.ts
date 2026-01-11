import { NextResponse } from 'next/server';
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import app, { db } from '@/lib/firebase';
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

import { novaChatCompletion } from '@/lib/novaClient'
import { getCachedVideoPath } from '@/lib/videoCache'

export async function POST(request: Request) {
  const tempFilesToCleanup: string[] = []; // Track temp files for cleanup
  const tempDirsToCleanup: string[] = []; // Track temp directories for cleanup

  try {
    const body = await request.json();
    const { projectId } = body;

    if (!projectId) {
      return NextResponse.json({ error: 'Project ID is required' }, { status: 400 });
    }

    const projectRef = doc(db, 'editorProjects', projectId);
    const projectSnap = await getDoc(projectRef);

    if (!projectSnap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const projectData = projectSnap.data();
    const videoUrl = projectData.videoUrl;

    if (!videoUrl) {
      return NextResponse.json({ error: 'No video URL found for this project' }, { status: 400 });
    }

    await updateDoc(projectRef, { status: 'analyzing_frames' });

    // 1. Download video once (cached across steps)
    const { videoPath: tempVideoPath } = await getCachedVideoPath({ projectId, videoUrl: String(videoUrl) });

    // 2. Execute the Python script to extract frames
    const pythonProcess = spawn('python', ['analyze_frames.py', tempVideoPath]);

    let pythonOutput = '';
    let errorOutput = '';

    for await (const chunk of pythonProcess.stdout) {
      pythonOutput += chunk;
    }
    for await (const chunk of pythonProcess.stderr) {
      errorOutput += chunk;
    }
    
    const exitCode = await new Promise((resolve) => {
      pythonProcess.on('close', resolve);
    });
    
    if (exitCode !== 0) {
      console.error(`Python script error (analyze_frames.py): ${errorOutput}`);
      await updateDoc(projectRef, { status: 'frame_analysis_failed' });
      throw new Error(`Frame analysis script failed with exit code ${exitCode}: ${errorOutput}`);
    }

    const { frame_paths } = JSON.parse(pythonOutput);
    if (!frame_paths || !Array.isArray(frame_paths) || frame_paths.length === 0) {
        throw new Error("Python script did not return frame paths.");
    }
    
    // The Python script creates a temp dir for frames, we need to clean it up.
    if (frame_paths.length > 0) {
        tempDirsToCleanup.push(path.dirname(frame_paths[0])); // All frames are in the same temp dir
    }

    const storage = getStorage(app);
    const frameAnalysis: { url: string, description: string }[] = [];

    // 3. Upload frames to Firebase Storage and get descriptions using Nova 2 Lite
    for (const framePath of frame_paths) {
      const imageBuffer = fs.readFileSync(framePath);
      tempFilesToCleanup.push(framePath); // Track frame files for cleanup

      const storagePath = `frame_analysis/${projectId}/${path.basename(framePath)}`;
      const imageRef = ref(storage, storagePath);
      await uploadBytes(imageRef, imageBuffer, { contentType: 'image/png' }); // Assuming PNG from Python
      const imageUrl = await getDownloadURL(imageRef);

      const visionPrompt = `Describe the image at this URL in detail, focusing on key visual elements, emotions, and any significant actions or objects.

Image URL: ${imageUrl}

Be concise but comprehensive.`;

      const description = await novaChatCompletion({
        messages: [{ role: 'user', content: visionPrompt }],
      })

      frameAnalysis.push({ url: imageUrl, description });
    }

    // 4. Update Firestore with frame analysis
    await updateDoc(projectRef, {
      frameAnalysis: frameAnalysis,
      status: 'frames_analyzed',
      updatedAt: serverTimestamp(),
    });

    return NextResponse.json({ success: true, message: 'Frame analysis complete.' });

  } catch (error) {
    console.error('Error in analyze-frames API:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    // Attempt to update project status to failed if a projectId was received
    try {
      const { projectId } = await request.json();
      if (projectId) {
        const projectRef = doc(db, 'editorProjects', projectId);
        await updateDoc(projectRef, { status: 'frame_analysis_failed' });
      }
    } catch (updateError) {
      console.error('Failed to update project status after frame analysis error:', updateError);
    }
    return NextResponse.json(
      { error: `Failed to analyze frames: ${errorMessage}` },
      { status: 500 }
    );
  } finally {
    // Clean up temporary files and directories
    for (const filePath of tempFilesToCleanup) {
      try { fs.unlinkSync(filePath); } catch (e) { console.error(`Error cleaning up file ${filePath}:`, e); }
    }
    for (const dirPath of tempDirsToCleanup) {
        try { fs.rmSync(dirPath, { recursive: true, force: true }); } catch (e) { console.error(`Error cleaning up dir ${dirPath}:`, e); }
    }
  }
}
