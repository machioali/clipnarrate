'use client'

/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowUp,
  ChevronDown,
  Film,
  History,
  Home,
  Loader2,
  Mic,
  Scissors,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

type NavTabKey = 'home' | 'history' | 'public'

function getYouTubeVideoId(rawUrl: string): string | null {
  try {
    const normalized = rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl : `https://${rawUrl}`
    const parsed = new URL(normalized)
    const host = parsed.hostname.toLowerCase()

    if (host.includes('youtube.com')) {
      const pathParts = parsed.pathname.split('/').filter(Boolean)

      if (pathParts[0] === 'shorts' && pathParts[1]) {
        return pathParts[1]
      }

      if (pathParts[0] === 'live' && pathParts[1]) {
        return pathParts[1]
      }

      const v = parsed.searchParams.get('v')
      if (v && v.length > 0) {
        return v
      }

      return null
    }

    if (host.includes('youtu.be')) {
      const parts = parsed.pathname.split('/').filter(Boolean)
      return parts[0] ?? null
    }

    return null
  } catch {
    return null
  }
}

function getTikTokVideoId(rawUrl: string): string | null {
  try {
    const normalized = rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl : `https://${rawUrl}`
    const parsed = new URL(normalized)
    const host = parsed.hostname.toLowerCase()
    if (!host.includes('tiktok.com')) return null

    const parts = parsed.pathname.split('/').filter(Boolean)
    const videoIndex = parts.indexOf('video')
    if (videoIndex !== -1 && parts[videoIndex + 1]) {
      const raw = parts[videoIndex + 1]
      const match = raw.match(/(\d+)/)
      return match ? match[1] : raw
    }

    return null
  } catch {
    return null
  }
}

type ComposerRatioOption = {
  id: string
  label: string
}

const COMPOSER_RATIOS: ComposerRatioOption[] = [
  { id: '16:9', label: 'Landscape' },
  { id: '9:16', label: 'Portrait' },
  { id: '1:1', label: 'Square' },
]

const MAX_FILE_SIZE_MB = 350

export default function ClipPipelinePage() {
  const router = useRouter()

  const [activeNavTab, setActiveNavTab] = useState<NavTabKey>('home')
  const [assistInput, setAssistInput] = useState('')
  const [clipIntentInput, setClipIntentInput] = useState('')

  const [chipReference, setChipReference] = useState(false)
  const [chipEnhance, setChipEnhance] = useState(false)

  const [composerRatioId, setComposerRatioId] = useState<string>(COMPOSER_RATIOS[0]?.id ?? '16:9')

  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null)
  const [sourceRemoteUrl, setSourceRemoteUrl] = useState<string>('')
  const [videoSource, setVideoSource] = useState<'upload' | 'url' | null>(null)
  const [isResolvingRemote, setIsResolvingRemote] = useState(false)
  const [resolveError, setResolveError] = useState<string | null>(null)

  const [projectId, setProjectId] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isCreatingProject, setIsCreatingProject] = useState(false)

  const sourceInputRef = useRef<HTMLInputElement | null>(null)

  const revokePreview = useCallback((url: string | null) => {
    if (url) URL.revokeObjectURL(url)
  }, [])

  useEffect(() => {
    return () => {
      revokePreview(sourcePreviewUrl)
    }
  }, [revokePreview, sourcePreviewUrl])

  const activeRatio = useMemo(() => {
    return COMPOSER_RATIOS.find((entry) => entry.id === composerRatioId) ?? COMPOSER_RATIOS[0]
  }, [composerRatioId])

  const aspectMeta = useMemo(() => {
    const id = composerRatioId
    const orientation = id === '1:1' ? 'square' : id === '9:16' ? 'portrait' : 'landscape'
    return { id, label: activeRatio?.label ?? id, orientation }
  }, [activeRatio?.label, composerRatioId])

  const [uploadedVideoSize, setUploadedVideoSize] = useState<{ width: number; height: number } | null>(null)
  const [uploadedVideoOrientation, setUploadedVideoOrientation] = useState<'landscape' | 'portrait' | null>(null)

  const previewWidthClass = useMemo(() => {
    if (uploadedVideoOrientation === 'landscape') return 'max-w-3xl sm:max-w-4xl'
    if (uploadedVideoOrientation === 'portrait') return 'max-w-[220px]'
    return 'max-w-md sm:max-w-lg'
  }, [uploadedVideoOrientation])

  const youtubeVideoId = useMemo(() => {
    if (videoSource !== 'url') return null
    return getYouTubeVideoId(sourceRemoteUrl.trim())
  }, [sourceRemoteUrl, videoSource])

  const tiktokVideoId = useMemo(() => {
    if (videoSource !== 'url') return null
    return getTikTokVideoId(sourceRemoteUrl.trim())
  }, [sourceRemoteUrl, videoSource])

  const isYouTubeShort = useMemo(() => {
    return videoSource === 'url' && !!youtubeVideoId && sourceRemoteUrl.includes('/shorts/')
  }, [sourceRemoteUrl, videoSource, youtubeVideoId])

  const canCreate = useMemo(() => {
    const hasPrompt = assistInput.trim().length > 0
    const hasVideo = videoSource === 'upload' ? Boolean(sourceFile) : videoSource === 'url' ? Boolean(sourceRemoteUrl.trim()) : false
    return hasPrompt && hasVideo && !isCreatingProject && !projectId
  }, [assistInput, isCreatingProject, projectId, sourceFile, sourceRemoteUrl, videoSource])

  const hasLocalPreview = Boolean(sourcePreviewUrl && sourceFile)
  const hasRemotePreview = Boolean(sourceRemoteUrl.trim()) && videoSource === 'url'
  const hasPreview = hasLocalPreview || hasRemotePreview

  const processSourceFile = useCallback(
    (file: File | null) => {
      if (!file) return false
      if (!file.type.startsWith('video/')) return false
      if (file.size > 350 * 1024 * 1024) return false

      setVideoSource('upload')
      setSourceFile(file)
      setChipReference(true)
      setResolveError(null)
      setSourceRemoteUrl('')
      revokePreview(sourcePreviewUrl)
      setSourcePreviewUrl(URL.createObjectURL(file))
      return true
    },
    [revokePreview, sourcePreviewUrl]
  )

  const handleLoadLink = useCallback(async () => {
    const url = sourceRemoteUrl.trim()
    if (!url) return
    setResolveError(null)
    setIsResolvingRemote(true)
    try {
      // Mirror STT UX (spinner/disabled) even though this page uses direct URLs.
      await new Promise((resolve) => setTimeout(resolve, 600))
      setVideoSource('url')
      setSourceFile(null)
      revokePreview(sourcePreviewUrl)
      setSourcePreviewUrl(null)
      setChipReference(true)
    } catch {
      setResolveError('Failed to load that link. Please try a direct video URL.')
    } finally {
      setIsResolvingRemote(false)
    }
  }, [revokePreview, sourcePreviewUrl, sourceRemoteUrl])

  const handleUpload: React.ChangeEventHandler<HTMLInputElement> = useCallback(
    (event) => {
      const file = event.target.files?.[0] ?? null
      const accepted = processSourceFile(file)
      if (accepted) event.target.value = ''
    },
    [processSourceFile]
  )

  const handleDrop: React.DragEventHandler<HTMLDivElement> = useCallback(
    (event) => {
      event.preventDefault()
      const file = event.dataTransfer.files?.[0] ?? null
      processSourceFile(file)
    },
    [processSourceFile]
  )

  const clearSource = useCallback(() => {
    setSourceFile(null)
    setChipReference(false)
    revokePreview(sourcePreviewUrl)
    setSourcePreviewUrl(null)
    setSourceRemoteUrl('')
    setVideoSource(null)
    setIsResolvingRemote(false)
    setResolveError(null)
    setUploadedVideoSize(null)
    setUploadedVideoOrientation(null)
    if (sourceInputRef.current) sourceInputRef.current.value = ''
  }, [revokePreview, sourcePreviewUrl])

  const resetAll = useCallback(() => {
    setAssistInput('')
    setClipIntentInput('')
    setChipEnhance(false)
    setComposerRatioId(COMPOSER_RATIOS[0]?.id ?? '16:9')
    clearSource()
    setProjectId(null)
  }, [clearSource])

  const createProject = useCallback(async () => {
    if (!assistInput.trim() || !videoSource) return
    if (projectId) return

    setIsCreatingProject(true)

    let finalVideoUrl = sourceRemoteUrl.trim()

    try {
      if (videoSource === 'upload' && sourceFile) {
        setIsUploading(true)
        const formData = new FormData()
        formData.append('file', sourceFile)

        const uploadResponse = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        })

        if (!uploadResponse.ok) {
          const errorBody = await uploadResponse.text().catch(() => '')
          throw new Error(errorBody || 'Failed to upload file.')
        }

        const uploadResult = (await uploadResponse.json().catch(() => null)) as any
        finalVideoUrl = typeof uploadResult?.videoUrl === 'string'
          ? uploadResult.videoUrl
          : typeof uploadResult?.uploadResult?.secure_url === 'string'
            ? uploadResult.uploadResult.secure_url
            : ''

        if (!finalVideoUrl) {
          throw new Error('Upload succeeded but returned no usable video URL.')
        }
      }

      const response = await fetch('/api/simple-clips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: assistInput,
          clipIntent: clipIntentInput.trim() || undefined,
          videoUrl: finalVideoUrl,
        }),
      })

      if (!response.ok) {
        const raw = await response.text().catch(() => '')
        const parsed: unknown = (() => {
          try {
            return raw ? (JSON.parse(raw) as unknown) : null
          } catch {
            return raw
          }
        })()
        const message =
          typeof parsed === 'string'
            ? parsed
            : parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
              ? String((parsed as { error?: unknown }).error)
              : `Failed to create project (status ${response.status})`
        throw new Error(message)
      }

      const data = (await response.json().catch(() => null)) as { projectId?: string } | null
      if (!data?.projectId) {
        throw new Error('Failed to create clips (missing projectId).')
      }

      setProjectId(data.projectId)

      router.push(`/clips/${data.projectId}`)

    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to create project.'
      console.error(msg)
      alert(msg)
    } finally {
      setIsCreatingProject(false)
      setIsUploading(false)
    }
  }, [assistInput, clipIntentInput, projectId, router, sourceFile, sourceRemoteUrl, videoSource])

  const onPipelineComplete = useCallback(() => {
    if (!projectId) return
    router.push(`/clips/${projectId}`)
  }, [projectId, router])

  return (
    <div className="relative flex h-screen min-h-screen overflow-hidden bg-background text-foreground">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 pb-28 pt-6 md:px-8">
          <div className="space-y-3">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Upload once. Let the pipeline find the best hooks.
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              This mirrors the landing-page service: upload a long video, describe the style, and track progress from preprocess → render.
            </p>
          </div>

          <div className="space-y-6">
            <div className="rounded-3xl border border-border/50 bg-card px-6 py-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">Source video</h2>
                  <p className="text-sm text-muted-foreground">Upload a video file or paste a public URL.</p>
                </div>
                {hasPreview ? (
                  <Button type="button" variant="ghost" className="rounded-full text-primary hover:bg-secondary" onClick={clearSource}>
                    <X className="mr-2 h-4 w-4" /> Clear
                  </Button>
                ) : null}
              </div>

              <div className="mt-6 w-full max-w-5xl">
                <Card className="rounded-[28px] border border-border/50 bg-card/95 shadow-xl">
                  <CardContent className="pt-8">
                    <div
                      className={cn(
                        'relative overflow-hidden rounded-[24px] border-2 border-dashed border-border/50 bg-gradient-to-b from-secondary/5 via-card to-secondary/10 p-4 text-center transition-colors sm:p-5',
                        hasPreview
                          ? 'cursor-default'
                          : 'cursor-pointer hover:border-primary/50 hover:shadow-lg'
                      )}
                      onDrop={(event) => {
                        event.preventDefault()
                        if (hasPreview) return
                        const file = event.dataTransfer.files?.[0] ?? null
                        processSourceFile(file)
                      }}
                      onDragOver={(event) => {
                        if (hasPreview) return
                        event.preventDefault()
                        event.dataTransfer.dropEffect = 'copy'
                      }}
                      onClick={() => {
                        if (hasPreview) return
                        sourceInputRef.current?.click()
                      }}
                    >
                      <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-3">
                        {hasPreview ? (
                          <div className="w-full mb-2">
                            {hasLocalPreview ? (
                              <div className={cn('w-full mx-auto', previewWidthClass)}>
                                <div
                                  className="relative inline-block w-full overflow-hidden rounded-2xl border border-[#d7defc] bg-black shadow-md"
                                  style={
                                    uploadedVideoSize
                                      ? { aspectRatio: `${uploadedVideoSize.width}/${uploadedVideoSize.height}` }
                                      : undefined
                                  }
                                >
                                  <video
                                    key={sourcePreviewUrl ?? 'local'}
                                    src={sourcePreviewUrl ?? ''}
                                    controls
                                    preload="metadata"
                                    className="block h-full w-full object-contain"
                                    onLoadedMetadata={(event) => {
                                      const video = event.currentTarget
                                      if (video.videoWidth && video.videoHeight) {
                                        const width = video.videoWidth
                                        const height = video.videoHeight
                                        setUploadedVideoSize({ width, height })
                                        setUploadedVideoOrientation(width >= height ? 'landscape' : 'portrait')
                                      }
                                    }}
                                  />
                                </div>
                              </div>
                            ) : youtubeVideoId ? (
                              <div
                                className={cn(
                                  'w-full mx-auto',
                                  isYouTubeShort ? 'max-w-[220px]' : 'max-w-3xl sm:max-w-4xl'
                                )}
                              >
                                <div
                                  className={cn(
                                    'relative inline-block w-full overflow-hidden rounded-2xl border border-[#d7defc] bg-black shadow-md',
                                    isYouTubeShort ? 'aspect-[9/16]' : 'aspect-video'
                                  )}
                                >
                                  <iframe
                                    src={`https://www.youtube.com/embed/${youtubeVideoId}`}
                                    title="YouTube video preview"
                                    className="h-full w-full border-0"
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                    allowFullScreen
                                  />
                                </div>
                              </div>
                            ) : tiktokVideoId ? (
                              <div className="w-full mx-auto max-w-[220px]">
                                <div className="relative inline-block w-full overflow-hidden rounded-2xl border border-[#d7defc] bg-black shadow-md aspect-[9/16]">
                                  <iframe
                                    src={`https://www.tiktok.com/embed/v2/${tiktokVideoId}`}
                                    title="TikTok video preview"
                                    className="h-full w-full border-0"
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                    allowFullScreen
                                    scrolling="no"
                                  />
                                </div>
                              </div>
                            ) : (
                              <div className="rounded-2xl border border-border/50 bg-card px-4 py-4 text-left shadow-sm">
                                <div className="flex items-center gap-3">
                                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border/50 bg-card shadow-sm">
                                    <Video className="h-6 w-6 text-primary" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground/80">Remote URL</p>
                                    <p className="mt-1 truncate text-sm font-semibold text-foreground">{sourceRemoteUrl.trim()}</p>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-border/50 bg-card shadow-lg shadow-primary/10">
                              <Upload className="h-8 w-8 text-primary" />
                            </div>
                            <div className="space-y-1.5 text-center">
                              <h3 className="text-lg font-semibold text-foreground">Upload your video or paste a link</h3>
                              <p className="text-sm text-muted-foreground">
                                Drag & drop a file here, or use the link field below. Great for interviews, podcasts, tutorials, and long-form.
                              </p>
                            </div>

                            <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-secondary/30 px-4 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-primary shadow-sm">
                              MP4, MOV, WEBM · Max {MAX_FILE_SIZE_MB}MB
                            </span>

                            <div className="w-full space-y-1 text-left">
                              <p className="text-sm font-semibold text-foreground">Paste media link (direct URLs)</p>
                            </div>

                            <div
                              className="mx-auto flex w-full max-w-lg flex-col gap-3 sm:flex-row sm:items-center"
                              onClick={(event) => event.stopPropagation()}
                            >
                              <div className="flex flex-1 items-center rounded-full border border-border/50 bg-card px-3 py-2 shadow-sm transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
                                <input
                                  type="url"
                                  value={sourceRemoteUrl}
                                  onChange={(event) => {
                                    setSourceRemoteUrl(event.target.value)
                                    setChipReference(Boolean(event.target.value.trim()))
                                  }}
                                  placeholder="https://..."
                                  className="w-full rounded-full bg-transparent px-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    void handleLoadLink()
                                  }}
                                  disabled={isResolvingRemote || !sourceRemoteUrl.trim()}
                                  className="ml-2 inline-flex items-center justify-center rounded-full bg-primary px-5 text-xs font-semibold uppercase tracking-[0.22em] text-primary-foreground shadow-lg shadow-primary/20 transition hover:brightness-110 disabled:cursor-not-allowed"
                                >
                                  {isResolvingRemote ? (
                                    <span className="flex items-center gap-2">
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading
                                    </span>
                                  ) : (
                                    'Load link'
                                  )}
                                </Button>
                              </div>
                            </div>

                            {resolveError ? <p className="w-full text-left text-xs text-destructive">{resolveError}</p> : null}

                            <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.24em] text-muted-foreground/60">
                              OR
                            </span>

                            <Button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation()
                                sourceInputRef.current?.click()
                              }}
                              className="mt-1 inline-flex w-full max-w-xs items-center justify-center rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-110"
                            >
                              <Upload className="mr-2 h-4 w-4" /> Upload video file
                            </Button>

                            <p className="text-xs text-[#95a1cf]">You can also drag & drop a file anywhere inside this box.</p>
                          </>
                        )}
                      </div>

                      <input
                        ref={sourceInputRef}
                        type="file"
                        accept="video/*"
                        onChange={handleUpload}
                        className="hidden"
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </div>
      </div>

      <aside className="relative w-[420px] shrink-0 border-l border-border/50 bg-card text-foreground">
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-border/50 px-8 py-6">
            <h2 className="text-sm font-semibold uppercase tracking-[0.32em] text-muted-foreground">Settings</h2>
            <button type="button" onClick={resetAll} className="text-xs font-medium text-primary transition hover:text-primary/80">
              Reset
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-8 pb-32">
            <section className="mt-6 rounded-[24px] border border-border/50 bg-gradient-to-br from-card via-secondary/5 to-secondary/10 px-4 py-4 shadow-sm">
              <div className="relative flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-3 text-primary-foreground shadow-lg" style={{ backgroundImage: 'linear-gradient(135deg, hsl(var(--primary)) 0%, hsl(var(--primary)/0.8) 100%)' }}>
                <div className="relative flex h-11 w-11 flex-none items-center justify-center">
                  <span className="absolute inset-0 rounded-2xl bg-gradient-to-br opacity-90" style={{ backgroundImage: 'linear-gradient(135deg, hsl(var(--primary)) 0%, hsl(var(--primary)/0.8) 100%)' }} />
                  <div className="rounded-3xl border border-white/20 bg-primary p-6 text-primary-foreground shadow-xl">
                    <div className="flex items-start gap-4">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
                        <Scissors className="h-6 w-6" />
                      </div>
                      <div className="flex-1">
                        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.26em] text-white/70">Mode</p>
                        <h3 className="mt-1 text-xl font-semibold">Simple</h3>
                        <p className="mt-1 text-[0.64rem] text-white/80">One request: analyze → pick moments → cut clips.</p>
                      </div>
                      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-white/25 text-white">
                        <Sparkles className="h-4 w-4" />
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-border/50 bg-card px-3 py-2 text-foreground">
                    <Sparkles className="h-4 w-4 text-primary" />
                    AI analysis + hook detection
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-border/50 bg-card px-3 py-2 text-foreground">
                    <Scissors className="h-4 w-4 text-primary" />
                    Generate + render clips
                  </div>
                </div>
              </div>
            </section>

            <section className="mt-6 rounded-2xl border border-border/50 bg-card px-5 py-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Assist chips</h3>
                  <p className="text-xs text-muted-foreground">These mirror the dashboard composer chips.</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setChipEnhance((v) => !v)}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] transition',
                    chipEnhance
                      ? 'border-primary bg-secondary text-primary'
                      : 'border-border/50 bg-card text-muted-foreground hover:border-primary/50'
                  )}
                >
                  Enhance
                </button>
                <button
                  type="button"
                  onClick={() => setChipReference(Boolean(sourceFile || sourceRemoteUrl.trim()))}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] transition',
                    chipReference
                      ? 'border-primary bg-secondary text-primary'
                      : 'border-border/50 bg-card text-muted-foreground hover:border-primary/50'
                  )}
                >
                  Reference
                </button>
              </div>
            </section>
          </div>
        </div>
      </aside>

      {activeNavTab === 'home' ? (
        <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-5 pointer-events-none">
          <div className="pointer-events-auto ml-10 w-full max-w-4xl space-y-3">
            {chipReference && (sourceFile || sourceRemoteUrl.trim()) ? (
              <div className="inline-flex max-w-xs items-center gap-2 rounded-full border border-border/50 bg-card/95 px-2.5 py-1.5 text-[10px] text-foreground shadow-sm backdrop-blur">
                <div className="relative h-7 w-7 overflow-hidden rounded-lg border border-border/50 bg-secondary/10">
                  <div className="flex h-full w-full items-center justify-center text-primary">
                    <Video className="h-4 w-4" />
                  </div>
                </div>
                <span className="min-w-0 truncate text-[10px] font-medium">
                  {sourceFile?.name ?? (sourceRemoteUrl.trim() ? 'Remote URL' : '')}
                </span>
                <button
                  type="button"
                  onClick={clearSource}
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-secondary text-muted-foreground transition hover:bg-secondary/80 hover:text-primary"
                  aria-label="Remove reference"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : null}

            <div className="relative w-full rounded-3xl border border-border/50 bg-card/90 px-6 pb-3.5 pt-3.5 shadow-2xl backdrop-blur-xl">
              <div className="flex items-start gap-2.5">
                <textarea
                  className="flex-1 resize-none overflow-y-auto bg-transparent px-1 text-[15px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/60"
                  placeholder="Describe your desired clip style, tone, hooks, and pacing..."
                  value={assistInput}
                  onChange={(event) => {
                    setAssistInput(event.target.value)
                    const element = event.currentTarget
                    element.style.height = 'auto'
                    const lineHeight = 18
                    const maxHeight = lineHeight * 5
                    const newHeight = Math.min(element.scrollHeight, maxHeight)
                    element.style.height = `${newHeight}px`
                    element.style.overflowY = element.scrollHeight > maxHeight ? 'auto' : 'hidden'
                  }}
                  rows={1}
                  onKeyDown={(event) => {
                    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'enter') {
                      event.preventDefault()
                      void createProject()
                    }
                  }}
                />
              </div>

              <div className="mt-2 flex items-start gap-2.5">
                <input
                  className="w-full rounded-2xl border border-border/50 bg-secondary/5 px-3.5 py-2 text-[13px] text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-primary/50"
                  placeholder="Optional: what moments should clips focus on? (e.g. playing with equipment, funny reactions)"
                  value={clipIntentInput}
                  onChange={(event) => setClipIntentInput(event.target.value)}
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between text-[12px] text-muted-foreground">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => sourceInputRef.current?.click()}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition',
                      chipReference ? 'bg-secondary text-primary font-semibold' : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Upload className="h-4 w-4" /> Reference
                  </button>

                  <button
                    type="button"
                    onClick={() => setChipEnhance(value => !value)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition',
                      chipEnhance ? 'bg-[#edf1ff] text-[#1c2451] font-semibold' : 'text-[#7f8ab5] hover:text-[#1c2451]'
                    )}
                  >
                    <Sparkles className="h-3 w-3" /> Enhance
                  </button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="inline-flex items-center gap-2.5 rounded-full border border-border/50 bg-card/90 px-3.5 py-1.5 text-left text-[12px] font-medium text-muted-foreground shadow-sm transition hover:border-primary/50 hover:text-foreground"
                      >
                        <span
                          className={cn(
                            'flex items-center justify-center rounded-md border border-border/50 bg-gradient-to-br from-secondary/10 via-card to-secondary/20 shadow-sm',
                            aspectMeta.orientation === 'landscape'
                              ? 'h-4 w-6'
                              : aspectMeta.orientation === 'square'
                                ? 'h-5 w-5'
                                : 'h-6 w-4'
                          )}
                        />
                        <span className="flex flex-col leading-tight">
                          <span className="text-[12px] font-semibold text-foreground">{aspectMeta.id}</span>
                          <span className="text-[10px] font-normal text-muted-foreground/80">Ratio</span>
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground/60" />
                      </button>
                    </DropdownMenuTrigger>

                    <DropdownMenuContent
                      align="start"
                      sideOffset={8}
                      className="w-72 rounded-2xl border border-border/50 bg-card/95 p-2 text-muted-foreground shadow-xl backdrop-blur"
                    >
                      {COMPOSER_RATIOS.map((ratio) => (
                        <DropdownMenuItem
                          key={ratio.id}
                          onSelect={() => setComposerRatioId(ratio.id)}
                          className={cn(
                            'group flex items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[11px] outline-none transition',
                            ratio.id === composerRatioId
                              ? 'bg-secondary text-foreground'
                              : 'hover:bg-secondary/50 hover:text-foreground'
                          )}
                        >
                          <span
                            className={cn(
                              'flex items-center justify-center rounded-md border border-[#dfe5ff] bg-gradient-to-br from-[#f4f6ff] via-white to-[#dbe4ff] shadow-sm transition group-hover:from-[#e9edff] group-hover:to-white',
                              ratio.id === '1:1' ? 'h-7 w-7' : ratio.id === '9:16' ? 'h-8 w-5' : 'h-6 w-10'
                            )}
                          />
                          <div className="flex flex-1 flex-col leading-tight">
                            <span className="text-[13px] font-semibold text-[#1c2451]">{ratio.id}</span>
                            <span className="text-[11px] font-medium text-[#4a6cff]">{ratio.label}</span>
                          </div>
                          {ratio.id === composerRatioId ? (
                            <span className="ml-auto inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#4a6cff]/10 text-[#4a6cff]">
                              <span className="h-2 w-2 rounded-full bg-[#4a6cff]" />
                            </span>
                          ) : null}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <input ref={sourceInputRef} type="file" accept="video/*" onChange={handleUpload} className="hidden" />
                </div>

                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border/50 bg-card text-foreground shadow-sm transition hover:bg-secondary/20"
                    aria-label="Voice input"
                  >
                    <Mic className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void createProject()}
                    disabled={!canCreate}
                    className={cn(
                      'inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-primary/50 disabled:shadow-none',
                      (isCreatingProject || isUploading) && 'pointer-events-none'
                    )}
                    aria-label="Create clips"
                  >
                    {isUploading || isCreatingProject ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between px-2 text-[11px] text-muted-foreground/60">
              <div>
                {projectId ? (
                  <span>
                    Project: <span className="font-semibold text-muted-foreground">{projectId}</span>
                  </span>
                ) : (
                  <span>
                    Ready to create clips
                  </span>
                )}
              </div>
              <div>{projectId ? 'Ready.' : 'Ctrl/Cmd + Enter to create'}</div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
