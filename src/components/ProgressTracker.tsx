'use client'

import { CheckCircle, Loader2, Circle } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { Card, CardContent } from '@/components/ui/card'
import type { ProjectStatus } from '@/types'

interface ProgressTrackerProps {
  status: ProjectStatus
  progress?: number
  message?: string
}

const statusSteps = [
  { key: 'pending_creation', label: 'Creating project' },
  { key: 'preprocessing_video', label: 'Downloading video' },
  { key: 'transcribing', label: 'Transcribing audio' },
  { key: 'detecting_clips', label: 'Detecting clips' },
  { key: 'generating_clips', label: 'Generating clips' },
  { key: 'completed', label: 'Completed' },
] as const

export function ProgressTracker({ status, progress, message }: ProgressTrackerProps) {
  const currentStepIndex = statusSteps.findIndex(step => step.key === status)
  
  return (
    <Card className="border border-border shadow-sm rounded-2xl bg-card/95">
      <CardContent className="pt-6 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-foreground">
              {statusSteps[currentStepIndex]?.label || 'Processing'}
            </span>
            {progress !== undefined && (
              <span className="text-muted-foreground">
                {Math.round(progress)}%
              </span>
            )}
          </div>
          {progress !== undefined && (
            <Progress value={progress} className="h-2" />
          )}
          {message && (
            <p className="text-xs text-muted-foreground">{message}</p>
          )}
        </div>

        <div className="space-y-2">
          {statusSteps.map((step, index) => {
            const isCompleted = index < currentStepIndex
            const isCurrent = index === currentStepIndex
            const isPending = index > currentStepIndex

            return (
              <div
                key={step.key}
                className="flex items-center gap-3 text-sm"
              >
                {isCompleted && (
                  <CheckCircle className="h-4 w-4 text-primary flex-shrink-0" />
                )}
                {isCurrent && (
                  <Loader2 className="h-4 w-4 text-primary animate-spin flex-shrink-0" />
                )}
                {isPending && (
                  <Circle className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                )}
                <span
                  className={
                    isCompleted || isCurrent
                      ? 'text-foreground'
                      : 'text-muted-foreground'
                  }
                >
                  {step.label}
                </span>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
