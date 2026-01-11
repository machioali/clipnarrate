'use client'

import { useState, useRef } from 'react'
import { Sparkles, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

interface PromptInputProps {
  value: string
  onChange: (value: string) => void
  onEnhance?: () => Promise<void>
  isEnhancing?: boolean
  maxCharacters?: number
  placeholder?: string
}

export function PromptInput({
  value,
  onChange,
  onEnhance,
  isEnhancing = false,
  maxCharacters = 50000,
  placeholder = "Describe the style and tone you want for your clips..."
}: PromptInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const textarea = e.target
    let newValue = textarea.value
    
    if (newValue.length > maxCharacters) {
      newValue = newValue.slice(0, maxCharacters)
    }
    
    onChange(newValue)
    
    // Auto-resize textarea
    textarea.style.height = 'auto'
    const newHeight = Math.min(textarea.scrollHeight, 24 * 4)
    textarea.style.height = `${newHeight}px`
  }

  return (
    <Card className="border border-border shadow-sm rounded-3xl bg-card/95">
      <CardContent className="pt-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-foreground">
              Describe your clips
            </label>
            {onEnhance && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onEnhance}
                disabled={isEnhancing || !value.trim()}
                className="h-8 gap-2"
              >
                {isEnhancing ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Enhancing...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3 w-3" />
                    Enhance
                  </>
                )}
              </Button>
            )}
          </div>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={handleChange}
            placeholder={placeholder}
            className="w-full min-h-[96px] p-3 rounded-xl border border-border bg-background text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            style={{ height: '96px' }}
          />
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {value.length} / {maxCharacters} characters
            </span>
            {value.length > maxCharacters * 0.9 && (
              <span className="text-destructive">
                Approaching character limit
              </span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
