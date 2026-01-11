'use client'

import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Video,
  FileText,
  Scissors,
  Sparkles,
  Clock,
  Wand2,
  Film,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ProcessingStep {
  id: string
  label: string
  description: string
  icon: React.ElementType
  status: 'pending' | 'processing' | 'completed' | 'error'
  progress?: number
}

interface ProcessingProgressProps {
  projectId: string
  onComplete?: () => void
}

const PIPELINE_STEPS: Omit<ProcessingStep, 'status' | 'progress'>[] = [
  {
    id: 'preprocess',
    label: 'Preprocessing Video',
    description: 'Analyzing video structure and extracting metadata',
    icon: Video,
  },
  {
    id: 'transcribe',
    label: 'Transcribing Audio',
    description: 'Converting speech to text with timestamps',
    icon: FileText,
  },
  {
    id: 'analyze',
    label: 'AI Analysis',
    description: 'Detecting hooks, emotions, and key moments',
    icon: Sparkles,
  },
  {
    id: 'detect',
    label: 'Finding Clips',
    description: 'Identifying the best segments for short-form content',
    icon: Scissors,
  },
  {
    id: 'enhance',
    label: 'Enhancing Clips',
    description: 'Adding captions, effects, and commentary',
    icon: Wand2,
  },
  {
    id: 'render',
    label: 'Rendering',
    description: 'Creating final video files',
    icon: Film,
  },
]

const STATUS_MAP: Record<string, string> = {
  'pending_creation': 'preprocess',
  'preprocessing_video': 'preprocess',
  'video_preprocessed': 'preprocess',
  'transcribing': 'transcribe',
  'analyzing_audio': 'transcribe',
  'transcribed': 'transcribe',
  'transcribed_partial': 'transcribe',
  'content_classified': 'analyze',
  'early_hooks_detected': 'analyze',
  'nova_motion_detected': 'analyze',
  'nova_emotions_detected': 'analyze',
  'clips_detected': 'detect',
  'sam3_reframing': 'detect',
  'sam3_reframed': 'detect',
  'generating_clips': 'enhance',
  'rendering_clips': 'render',
  'done': 'completed',
  'failed': 'error',
}

export function ProcessingProgress({ projectId, onComplete }: ProcessingProgressProps) {
  const [steps, setSteps] = useState<ProcessingStep[]>(
    PIPELINE_STEPS.map(step => ({ ...step, status: 'pending' as const }))
  )
  const [currentStatus, setCurrentStatus] = useState<string>('pending_creation')
  const [overallProgress, setOverallProgress] = useState(0)
  const [elapsedTime, setElapsedTime] = useState(0)
  const [stalled, setStalled] = useState(false)
  const [isKicking, setIsKicking] = useState(false)

  const lastStatusRef = useRef<string>('pending_creation')
  const lastChangeAtRef = useRef<number>(Date.now())
  const pollDelayMsRef = useRef<number>(2500)
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const kickDelayMsRef = useRef<number>(2500)
  const kickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastKickAtRef = useRef<number>(0)

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedTime(prev => prev + 1)
    }, 1000)

    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    const scheduleNext = (ms: number) => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
      pollTimerRef.current = setTimeout(() => {
        void pollStatus()
      }, ms)
    }

    const pollStatus = async () => {
      try {
        if (typeof document !== 'undefined' && document.hidden) {
          scheduleNext(5000)
          return
        }

        const response = await fetch(`/api/projects/${projectId}`, {
          method: 'GET',
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' }
        })
        if (!response.ok) {
          console.warn('Failed to fetch project status:', response.status)
          scheduleNext(3000)
          return
        }

        const data = await response.json()
        const status = data.status || 'pending_creation'
        setCurrentStatus(status)

        if (status !== lastStatusRef.current) {
          lastStatusRef.current = status
          lastChangeAtRef.current = Date.now()
          pollDelayMsRef.current = 2500
          setStalled(false)
        } else {
          // Exponential-ish backoff while status is unchanged to reduce request spam.
          pollDelayMsRef.current = Math.min(12000, Math.round(pollDelayMsRef.current * 1.25))
          if (Date.now() - lastChangeAtRef.current > 60000) {
            setStalled(true)
          }
        }

        if (status === 'done' || status === 'preview_clip_ready' || (data.clips && data.clips.length > 0)) {
          if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
          onComplete?.()
          return
        }

        if (status.includes('failed') || status === 'rejected_weak_content') {
          if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
          return
        }

        // Update step statuses based on current pipeline status
        const currentStepId = STATUS_MAP[status] || 'preprocess'
        const currentStepIndex = PIPELINE_STEPS.findIndex(s => s.id === currentStepId)

        setSteps(prev => prev.map((step, idx) => {
          if (idx < currentStepIndex) {
            return { ...step, status: 'completed' as const, progress: 100 }
          } else if (idx === currentStepIndex) {
            return { ...step, status: 'processing' as const, progress: 50 }
          } else {
            return { ...step, status: 'pending' as const, progress: 0 }
          }
        }))

        // Calculate overall progress
        const completedSteps = currentStepIndex
        const totalSteps = PIPELINE_STEPS.length
        const progress = Math.min(95, Math.round((completedSteps / totalSteps) * 100))
        setOverallProgress(progress)

      } catch (error) {
        console.error('Error polling status:', error)
      } finally {
        scheduleNext(pollDelayMsRef.current)
      }
    }

    void pollStatus()

    return () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
    }
  }, [projectId, onComplete])

  useEffect(() => {
    const scheduleKick = (ms: number) => {
      if (kickTimerRef.current) clearTimeout(kickTimerRef.current)
      kickTimerRef.current = setTimeout(() => {
        void autoKick()
      }, ms)
    }

    const autoKick = async () => {
      try {
        if (typeof document !== 'undefined' && document.hidden) {
          scheduleKick(8000)
          return
        }

        // Don't hammer the server.
        if (Date.now() - lastKickAtRef.current < 1500) {
          scheduleKick(4000)
          return
        }

        // If we've already completed/failed, don't keep kicking.
        if (currentStatus === 'done' || currentStatus.includes('failed') || currentStatus === 'rejected_weak_content') {
          return
        }

        lastKickAtRef.current = Date.now()

        const response = await fetch(`/api/projects/${projectId}`, {
          method: 'GET',
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' }
        })
        if (!response.ok) {
          console.warn('Failed to fetch project status:', response.status)
          scheduleKick(3000)
          return
        }

        const data = await response.json()
        const preferredMode = data.preferredMode || 'heavy'

        const res = await fetch('/api/run-pipeline', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId, mode: preferredMode }),
        }).catch(() => null)

        if (res && res.ok) {
          // Keep fairly quick while work is actively progressing.
          kickDelayMsRef.current = 2500
        } else {
          // Backoff on transient issues.
          kickDelayMsRef.current = Math.min(15000, Math.round(kickDelayMsRef.current * 1.4))
        }
      } catch (e) {
        console.error('autoKick failed', e)
        kickDelayMsRef.current = Math.min(15000, Math.round(kickDelayMsRef.current * 1.4))
      } finally {
        scheduleKick(kickDelayMsRef.current)
      }
    }

    void autoKick()

    return () => {
      if (kickTimerRef.current) clearTimeout(kickTimerRef.current)
    }
  }, [projectId, currentStatus])

  const kickPipeline = async () => {
    try {
      setIsKicking(true)
      await fetch('/api/run-pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, mode: 'fast' }),
      })
      lastChangeAtRef.current = Date.now()
      pollDelayMsRef.current = 1500
      setStalled(false)
    } catch (e) {
      console.error('Failed to kick pipeline', e)
    } finally {
      setIsKicking(false)
    }
  }

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const getStatusMessage = () => {
    if (currentStatus === 'done' || currentStatus === 'preview_clip_ready') return 'Processing complete!'
    if (currentStatus.includes('failed')) return 'Processing failed'
    if (currentStatus === 'rejected_weak_content') return 'No suitable clips found'
    return 'Processing your video...'
  }

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="text-center"
      >
        {/* Animated Gradient Orb */}
        <motion.div
          className="relative w-24 h-24 mx-auto mb-8"
          animate={{
            scale: [1, 1.1, 1],
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut"
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500 via-purple-500 to-pink-500 rounded-full blur-xl opacity-60" />
          <div className="absolute inset-0 bg-gradient-to-br from-blue-400 via-purple-400 to-pink-400 rounded-full" />
          <motion.div
            className="absolute inset-2 bg-white rounded-full flex items-center justify-center"
            animate={{ rotate: 360 }}
            transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
          >
            <Sparkles className="w-8 h-8 text-blue-600" />
          </motion.div>
        </motion.div>

        {/* Status Text */}
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-2xl font-semibold text-gray-900 mb-3"
        >
          {getStatusMessage()}
        </motion.h1>

        {/* Progress Percentage */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="mb-6"
        >
          <div className="text-5xl font-bold text-gray-900 mb-2">
            {overallProgress}%
          </div>
          <p className="text-sm text-orange-500">
            Your video is being uploaded. Don't close or refresh the page.
          </p>
        </motion.div>

        {/* Minimal Progress Bar */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="w-80 max-w-full mx-auto"
        >
          <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500"
              initial={{ width: 0 }}
              animate={{ width: `${overallProgress}%` }}
              transition={{ duration: 0.5 }}
            />
          </div>
        </motion.div>

        {/* Current Step Description */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="mt-8 text-sm text-gray-600"
        >
          {steps.find(s => s.status === 'processing')?.description || 'Processing...'}
        </motion.div>

        {stalled && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 w-80 max-w-full mx-auto rounded-xl border border-amber-200 bg-amber-50 p-3"
          >
            <div className="flex items-start gap-2 text-left">
              <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5" />
              <div className="flex-1">
                <div className="text-sm font-medium text-amber-900">Still working…</div>
                <div className="text-xs text-amber-800 mt-0.5">
                  If this stays here for a while, click below to re-trigger the runner.
                </div>
              </div>
            </div>
            <div className="mt-3">
              <Button
                onClick={kickPipeline}
                disabled={isKicking}
                variant="outline"
                className="w-full"
              >
                <RefreshCw className={`w-4 h-4 mr-2 ${isKicking ? 'animate-spin' : ''}`} />
                Kick pipeline
              </Button>
            </div>
          </motion.div>
        )}

        {/* Elapsed Time */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="mt-4 flex items-center justify-center gap-2 text-xs text-gray-500"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>{formatTime(elapsedTime)}</span>
        </motion.div>
      </motion.div>
    </div>
  )
}
