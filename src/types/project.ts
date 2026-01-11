export interface Project {
  id: string;
  userId: string; // ID of the user who owns the project
  videoUrl: string; // URL of the original video (Firebase Storage or external)
  prompt: string; // User's initial prompt/description
  status: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt: string; // ISO date string
  updatedAt: string; // ISO date string
  
  // Pipeline Step 1: Preprocessing results (simulated)
  analysisData?: {
    sceneChanges: number[]; // Array of timestamps (in seconds)
    motionScores: { timestamp: number; score: number }[];
    audioTranscript: { text: string; start: number; end: number }[];
    // Add more as needed for detailed simulation
  };

  // Pipeline Step 2: Candidate clips (simulated)
  candidateClips?: {
    id: string;
    startTime: number; // in seconds
    endTime: number; // in seconds
    preliminaryScore: number; // 0-1
    metadata?: { [key: string]: unknown }; // Structured info (Step 3)
  }[];

  // Pipeline Step 4: AI Scoring & Matching results (simulated)
  finalClips?: Clip[]; // Array of finalized clips after AI scoring and styling
}

export interface Clip {
  id: string;
  projectId: string;
  title: string;
  duration: number; // in seconds
  platform?: 'YouTube Shorts' | 'TikTok' | 'Reels' | 'YouTube' | 'Instagram' | 'X';
  videoUrl: string; // URL of the generated clip
  thumbnailUrl?: string;
  finalScore: number; // 0-1
  enhancementRecommendations?: string[];
  // Add other properties as needed
}

export interface User {
  id: string;
  email: string;
  name?: string;
  // Add other user-related fields
}
