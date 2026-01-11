'use client'

import { useRef } from 'react'
import { Upload } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'

interface VideoUploaderProps {
  onFileSelect: (file: File) => void
  disabled?: boolean
}

export function VideoUploader({ onFileSelect, disabled }: VideoUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file && file.type.startsWith('video/')) {
      onFileSelect(file)
    }
  }

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    const file = event.dataTransfer.files?.[0]
    if (file && file.type.startsWith('video/')) {
      onFileSelect(file)
    }
  }

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
  }

  return (
    <Card className="border border-border shadow-sm rounded-3xl bg-card/95 overflow-hidden">
      <CardContent className="pt-6">
        <div
          className="border-2 border-dashed rounded-2xl p-6 sm:p-8 bg-muted/70 border-border shadow-sm cursor-pointer hover:bg-muted/90 transition-colors"
          onDragOver={disabled ? undefined : handleDragOver}
          onDrop={disabled ? undefined : handleDrop}
          onClick={() => !disabled && fileInputRef.current?.click()}
        >
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="rounded-full bg-primary/10 p-3">
              <Upload className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">
                Drop your video here or click to browse
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Supports MP4, MOV, AVI, and more
              </p>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={handleFileChange}
            className="hidden"
            disabled={disabled}
          />
        </div>
      </CardContent>
    </Card>
  )
}
