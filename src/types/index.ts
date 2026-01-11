export interface Video {
  id: string
  title: string
  url: string
  thumbnail?: string
  duration?: number
  uploadedAt: Date
  userId: string
  status: 'processing' | 'completed' | 'failed'
}

export interface Clip {
  id: string
  videoId: string
  title: string
  startTime: number
  endTime: number
  transcript?: string
  commentary?: string
  voiceover?: string
  effects: Effect[]
  status: 'processing' | 'completed' | 'failed'
  createdAt: Date
}

export interface Effect {
  id: string
  type: 'transition' | 'sound' | 'animation' | 'text' | 'zoom' | 'circle' | 'arrow'
  timestamp: number
  duration?: number
  properties: Record<string, unknown>
}

export interface Template {
  id: string
  name: string
  userId: string
  voiceSettings: VoiceSettings
  visualSettings: VisualSettings
  effects: Effect[]
  isDefault?: boolean
  createdAt: Date
}

export interface VoiceSettings {
  voice: string
  speed: number
  pitch: number
  style: 'dramatic' | 'hype' | 'funny' | 'calm' | 'meme' | 'professional'
  language: string
}

export interface VisualSettings {
  aspectRatio: '16:9' | '9:16' | '1:1'
  resolution: '1080p' | '720p' | '4k'
  backgroundColor: string
  textColor: string
  fontSize: number
  fontFamily: string
  captionStyle: 'minimal' | 'bold' | 'animated' | 'highlighted'
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

export interface ProcessingJob {
  id: string
  videoId: string
  clipId: string
  status: 'queued' | 'processing' | 'completed' | 'failed'
  progress: number
  estimatedCompletion?: Date
  error?: string
  createdAt: Date
  updatedAt: Date
}

export interface PublishSettings {
  platforms: Platform[]
  scheduledTime?: Date
  country: string
  language: string
  autoPublish: boolean
  tags: string[]
  description: string
}

export interface Platform {
  name: 'youtube' | 'tiktok' | 'instagram' | 'twitter'
  enabled: boolean
  accountConnected: boolean
  settings: Record<string, unknown>
}

export interface User {
  id: string
  email: string
  displayName?: string
  photoURL?: string
  subscription: 'free' | 'basic' | 'pro' | 'agency'
  usage: {
    clipsGenerated: number
    minutesProcessed: number
    templatesCreated: number
  }
  limits: {
    maxClips: number
    maxMinutes: number
    maxTemplates: number
  }
  createdAt: Date
}

export interface AICommand {
  timestamp: number
  command: string
  type: 'effect' | 'audio' | 'visual' | 'transition'
  processed: boolean
}

export type ProjectStatus = 
  | 'pending_creation'
  | 'preprocessing_video'
  | 'transcribing'
  | 'detecting_clips'
  | 'generating_clips'
  | 'clips_rendered'
  | 'clips_failed'
  | 'completed'
  | 'failed'

export type PipelineMode = 'fast' | 'heavy'


export interface ProjectData {
  id: string
  videoUrl: string
  prompt: string
  status: ProjectStatus
  mode: PipelineMode
  preferredMode?: PipelineMode
  generateRequested?: boolean
  playbackUrl?: string
  transcript?: TranscriptSegment[]
  structuredClips?: SuggestedClip[]
  previewClip?: RenderedClip
  renderedClips?: RenderedClip[]
  clips?: SuggestedClip[]
  voiceoverSegments?: VoiceoverSegment[]
  effects?: TimelineEffect[]
  duration?: number
  currentTime?: number
  lastStep?: string
  error?: string
  createdAt: any
  updatedAt: any
  lockUntilMs?: number
  activeLockKey?: string
}

export interface VoiceoverSegment {
  id: string
  text: string
  startTime: number
  endTime: number
  voice: string
  effects: string[]
}

export interface TimelineEffect {
  id: string
  type: string
  timestamp: number
  duration?: number
  properties: Record<string, unknown>
}

export interface TranscriptSegment {
  id?: string
  text: string
  startSec: number
  endSec: number
}

export interface SuggestedClip {
  id?: string
  startSec: number
  endSec: number
  reason?: string
  score?: number
  reasonList?: string[]
  transcriptSnippet?: string
  keywords?: string[]
  mode?: PipelineMode
  signals?: {
    sceneChange: boolean
    audioPeak: boolean
    dialogue: boolean
  }
}

export interface RenderedClip {
  id: string
  startSec: number
  endSec: number
  localPath?: string
  cloudinaryUrl?: string
  reason?: string
  score?: number
}

export interface UploadResponse {
  videoUrl: string
  file?: string
  uploadResult?: {
    secure_url: string
  }
}

export interface CreateProjectResponse {
  projectId: string
}

export interface PipelineProgress {
  stage: 'downloading' | 'preprocessing' | 'transcribing' | 'detecting' | 'generating' | 'completed'
  percent: number
  message: string
}

export interface VideoMetadata {
  width: number
  height: number
  duration: number
  orientation: 'landscape' | 'portrait'
  sceneChanges?: number[]
  audioPeaksSec?: number[]
}
