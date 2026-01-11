'use client'

/* eslint-disable @next/next/no-img-element */

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import { AlertCircle, Check, ClipboardCopy, FileImage, Loader2, Share2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'

type ExtractionResult = {
  summary: string
  longFormPrompt: string
}

const INITIAL_RESULT: ExtractionResult = {
  summary: 'Upload an image to extract a prompt.',
  longFormPrompt: '',
}

export default function ImageToPromptPage() {
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [result, setResult] = useState<ExtractionResult>(INITIAL_RESULT)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shareCopyState, setShareCopyState] = useState<'idle' | 'copied'>('idle')

  const imageInputRef = useRef<HTMLInputElement | null>(null)

  const handleImageSelection = useCallback(
    (file: File | null) => {
      if (!file) {
        setImageFile(null)
        if (imageUrl) {
          URL.revokeObjectURL(imageUrl)
          setImageUrl(null)
        }
        setResult(INITIAL_RESULT)
        setError(null)
        return
      }

      if (!file.type.startsWith('image/')) {
        setError('Upload a PNG, JPG, or WEBP image to analyze.')
        return
      }

      if (file.size > 25 * 1024 * 1024) {
        setError('Image too large. Keep under 25MB.')
        return
      }

      setError(null)
      setImageFile(file)
      if (imageUrl) URL.revokeObjectURL(imageUrl)
      setImageUrl(URL.createObjectURL(file))
    },
    [imageUrl]
  )

  const onImageDrop: React.DragEventHandler<HTMLDivElement> = useCallback(
    (event) => {
      event.preventDefault()
      const file = event.dataTransfer.files?.[0] ?? null
      handleImageSelection(file)
    },
    [handleImageSelection]
  )

  const resetResult = useCallback(() => {
    setResult(INITIAL_RESULT)
    setShareCopyState('idle')
    setError(null)
  }, [])

  const analyzeImage = useCallback(async () => {
    if (!imageFile) {
      setError('Upload an image to begin extraction.')
      return
    }

    try {
      setIsAnalyzing(true)
      setError(null)

      const form = new FormData()
      form.append('image', imageFile)

      const response = await fetch('/api/itp', {
        method: 'POST',
        body: form,
      })

      if (!response.ok) {
        throw new Error(await response.text())
      }

      const payload = (await response.json()) as {
        success?: boolean
        summary?: string
        longFormPrompt?: string
        message?: string
      }

      if (!payload?.success) {
        throw new Error(payload?.message || 'Failed to analyze image.')
      }

      setResult((prev) => ({
        summary: payload.summary ?? prev.summary,
        longFormPrompt: payload.longFormPrompt ?? prev.longFormPrompt,
      }))

      setShareCopyState('idle')
    } catch (err) {
      console.error('[ITP] analysis error:', err)
      setError(err instanceof Error ? err.message : 'Image analysis failed.')
    } finally {
      setIsAnalyzing(false)
    }
  }, [imageFile])

  useEffect(() => {
    if (!imageFile) return
    analyzeImage()
  }, [analyzeImage, imageFile])

  const copyPromptToClipboard = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(result.longFormPrompt)
      setShareCopyState('copied')
      setTimeout(() => setShareCopyState('idle'), 1500)
    } catch (err) {
      console.error('Copy prompt failed', err)
    }
  }, [result.longFormPrompt])

  const sharePrompt = useCallback(() => {
    if (navigator.share) {
      navigator
        .share({
          title: 'Extracted Image Prompt',
          text: result.longFormPrompt,
        })
        .catch(() => { })
    } else {
      copyPromptToClipboard()
    }
  }, [copyPromptToClipboard, result.longFormPrompt])

  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl)
    }
  }, [imageUrl])

  return (
    <>
      <div className="relative flex min-h-screen overflow-hidden bg-background text-foreground">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-6 pb-16 pt-10 sm:px-10 lg:px-12 xl:px-16">
          {error ? (
            <div className="mb-6 flex items-start gap-3 rounded-2xl border border-[#ffd8d8] bg-[#fff2f2] px-4 py-3 text-sm text-[#c83636]">
              <AlertCircle className="mt-0.5 h-4 w-4" />
              <p>{error}</p>
            </div>
          ) : null}

          <div className="flex flex-1 items-start justify-center">
            <div className="w-full max-w-2xl">
              <div className="rounded-[26px] border border-[#e2e7ff] bg-white p-6 shadow-[0_24px_60px_rgba(74,96,144,0.12)]">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-500">Image to Prompt</h2>
                    <p className="mt-1 text-sm text-muted-foreground">Extract descriptive prompts from any image.</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleImageSelection(null)}
                    className="rounded-full border border-[#dfe5ff] bg-[#f8f9ff] px-4 text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                  >
                    Reset
                  </Button>
                </div>

                <div
                  onDrop={onImageDrop}
                  onDragOver={(event) => {
                    event.preventDefault()
                    event.dataTransfer.dropEffect = 'copy'
                  }}
                  className="mt-5 flex flex-col items-center gap-4 rounded-2xl border border-dashed border-[#c7d2ff] bg-[#f8f9ff] p-8 text-center text-sm text-[#66739e] shadow-[0_12px_30px_rgba(65,82,132,0.12)]"
                >
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-[#4a6cff] shadow-[0_12px_24px_rgba(74,108,255,0.24)]">
                    <FileImage className="h-8 w-8" />
                  </div>
                  <div>
                    <p className="text-base font-semibold text-[#1c2451]">{imageFile ? imageFile.name : 'Drop your image here'}</p>
                    <p className="mt-1 text-xs text-[#7d89b8]">PNG, JPG, WEBP up to 25MB.</p>
                  </div>

                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => imageInputRef.current?.click()}
                      className="rounded-full border border-[#dfe5ff] bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                    >
                      <Upload className="mr-2 h-4 w-4" /> Browse files
                    </Button>
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(event) => handleImageSelection(event.target.files?.[0] ?? null)}
                    />

                    <Button
                      type="button"
                      onClick={analyzeImage}
                      disabled={!imageFile || isAnalyzing}
                      className="rounded-full bg-[#4a6cff] px-5 text-xs font-semibold uppercase tracking-[0.24em] text-white shadow-[0_14px_32px_rgba(74,108,255,0.32)] hover:bg-[#2f3fa0] disabled:cursor-not-allowed disabled:bg-[#aeb9e3]"
                    >
                      {isAnalyzing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Extract prompt
                    </Button>
                  </div>

                  {imageUrl ? (
                    <div className="mt-6 w-full overflow-hidden rounded-2xl border border-[#dfe5ff] bg-white">
                      <img src={imageUrl} alt="Reference" className="block w-full h-auto" />
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>

        <aside className="hidden w-full max-w-[420px] shrink-0 border-l border-[#dfe5ff] bg-white/97 text-[#1c2451] shadow-[0_0_40px_rgba(36,46,94,0.08)] lg:flex lg:h-screen lg:flex-col">
          <div className="flex-1 overflow-y-auto px-6 pb-16 pt-10">
            <div className="rounded-[26px] border border-border/50 bg-card/40 backdrop-blur-xl p-5 shadow-xl">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-foreground">Prompt</h3>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={copyPromptToClipboard}
                    disabled={!result.longFormPrompt}
                    className="rounded-full border border-[#dfe5ff] bg-[#f8f9ff] text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                  >
                    {shareCopyState === 'copied' ? <Check className="mr-2 h-4 w-4" /> : <ClipboardCopy className="mr-2 h-4 w-4" />}
                    Copy
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={sharePrompt}
                    disabled={!result.longFormPrompt}
                    className="rounded-full border border-[#dfe5ff] bg-[#f8f9ff] text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                  >
                    <Share2 className="mr-2 h-4 w-4" /> Share
                  </Button>
                </div>
              </div>

              <p className="mt-3 text-xs text-[#66739e]">{result.summary}</p>

              <textarea
                readOnly
                value={result.longFormPrompt}
                placeholder="Your extracted prompt will appear here."
                className="mt-4 h-[60vh] w-full resize-none rounded-2xl border border-[#dfe5ff] bg-[#f8f9ff] px-4 py-3 text-sm text-[#1c2451] outline-none placeholder:text-[#94a0c7]"
              />

              <div className="mt-4 flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetResult}
                  className="rounded-full border border-[#dfe5ff] bg-[#f8f9ff] px-4 text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                >
                  Clear
                </Button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}
