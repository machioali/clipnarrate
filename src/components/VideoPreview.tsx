'use client'

import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface VideoPreviewProps {
  videoUrl: string
  fileName?: string
  fileSize?: number
  orientation?: 'landscape' | 'portrait'
  onRemove: () => void
}

export function VideoPreview({ 
  videoUrl, 
  fileName, 
  fileSize, 
  orientation,
  onRemove 
}: VideoPreviewProps) {
  const previewWidthClass = orientation === 'landscape'
    ? 'max-w-3xl sm:max-w-4xl'
    : orientation === 'portrait'
      ? 'max-w-[220px]'
      : 'max-w-md sm:max-w-lg'

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className={`w-full mx-auto ${previewWidthClass}`}>
        <div className="relative inline-block w-full rounded-2xl overflow-hidden shadow-md">
          <video
            src={videoUrl}
            className="block w-full h-full"
            controls
            playsInline
          />
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="min-w-0 text-left">
            {fileName && (
              <p className="font-medium text-foreground truncate">
                {fileName}
              </p>
            )}
            {fileSize && (
              <p className="text-[11px]">
                {(fileSize / (1024 * 1024)).toFixed(2)} MB · Local preview
              </p>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onRemove}
            className="h-9 w-9 rounded-full"
            aria-label="Remove video"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
