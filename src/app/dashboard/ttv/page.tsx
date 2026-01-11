'use client'

/* eslint-disable @next/next/no-img-element */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ArrowUp,
  ChevronRight,
  ChevronLeft,
  Clapperboard,
  Clock,
  Download,
  Film,
  History,
  Home,
  Loader2,
  Mic,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

type StylePreset = {
  id: string
  title: string
  description: string
  gradient: string
  accent: string
}

type MotionPreset = {
  id: string
  title: string
  description: string
  badge: string
}

type ResolutionOption = {
  id: string
  label: string
  dimensions: string
}

type GeneratedClip = {
  id: string
  prompt: string
  url: string
  poster: string
  duration: number
  resolutionId: string
  frameRate: number
  styleId: string
  motionId: string
  createdAt: number
  status: 'processing' | 'ready'
}

const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'cinematic',
    title: 'Cinematic Scope',
    description: 'High dynamic range with filmic contrast and anamorphic bokeh.',
    gradient: 'linear-gradient(135deg, #2d6bff 0%, #6a8dff 100%)',
    accent: 'bg-[#2d6bff]',
  },
  {
    id: 'dreamscape',
    title: 'Dreamscape',
    description: 'Soft focus, pastel atmospherics, and floating particles.',
    gradient: 'linear-gradient(135deg, #ff9a9e 0%, #fad0c4 100%)',
    accent: 'bg-[#ff9a9e]',
  },
  {
    id: 'neo-noir',
    title: 'Neo-Noir',
    description: 'Moody silhouettes, neon reflections, and rainy streets.',
    gradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 45%, #475569 100%)',
    accent: 'bg-[#1e293b]',
  },
]

const MOTION_PRESETS: MotionPreset[] = [
  {
    id: 'tracking',
    title: 'Tracking Dolly',
    description: 'Smooth lateral glide following the main subject.',
    badge: 'Most popular',
  },
  {
    id: 'aerial',
    title: 'Aerial Orbit',
    description: 'Drone-inspired 360° reveal circling the scene anchor.',
    badge: '360°',
  },
  {
    id: 'push',
    title: 'Push In',
    description: 'Focused forward move to highlight facial emotion.',
    badge: 'Close-up',
  },
]

const RESOLUTIONS: ResolutionOption[] = [
  { id: '720p', label: 'HD', dimensions: '1280 × 720' },
  { id: '1080p', label: 'Full HD', dimensions: '1920 × 1080' },
  { id: 'square', label: 'Square', dimensions: '1024 × 1024' },
]

const SAMPLE_VIDEO = 'https://storage.googleapis.com/coverr-main/mp4/Mt_Baker.mp4'

type NavTabKey = 'home' | 'history' | 'public'

type ComposerRatioOption = {
  id: string
  label: string
  resolutionId: ResolutionOption['id']
  orientation: 'landscape' | 'portrait' | 'square'
}

const COMPOSER_RATIOS: ComposerRatioOption[] = [
  { id: '16:9', label: 'Landscape', resolutionId: '1080p', orientation: 'landscape' },
  { id: '1:1', label: 'Square', resolutionId: 'square', orientation: 'square' },
]

type VideoModelOption = {
  id: string
  label: string
}

const VIDEO_MODELS: VideoModelOption[] = [
  { id: 'storyboard-v1', label: 'Storyboard v1' },
  { id: 'storyboard-v2', label: 'Storyboard v2' },
]

export default function TextToVideoPage() {
  const [prompt, setPrompt] = useState(
    'Wide establishing shot of a futuristic coastal city at golden hour, shimmering water, glass skyscrapers, slow camera glide, hazy pastel sky'
  )
  const [styleId, setStyleId] = useState<string>('cinematic')
  const [motionId, setMotionId] = useState<string>('tracking')
  const [resolutionId, setResolutionId] = useState<string>('1080p')
  const [frameRate, setFrameRate] = useState<number>(24)
  const [duration, setDuration] = useState<number>(8)
  const [includeSoundtrack, setIncludeSoundtrack] = useState<boolean>(true)
  const [videoModelId, setVideoModelId] = useState<string>(VIDEO_MODELS[0]?.id ?? 'storyboard-v1')
  const [clips, setClips] = useState<GeneratedClip[]>([])
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  const [referenceFile, setReferenceFile] = useState<File | null>(null)
  const [referencePreviewUrl, setReferencePreviewUrl] = useState<string | null>(null)
  const [chipReference, setChipReference] = useState(false)

  const [activeNavTab, setActiveNavTab] = useState<NavTabKey>('home')
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true)

  const generationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const referenceInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem('ttv_right_sidebar_open')
      if (raw === '0') setRightSidebarOpen(false)
    } catch {}
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem('ttv_right_sidebar_open', rightSidebarOpen ? '1' : '0')
    } catch {}
  }, [rightSidebarOpen])

  const handleReferenceFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0] ?? null

      if (!file) {
        setReferenceFile(null)
        if (referencePreviewUrl) {
          URL.revokeObjectURL(referencePreviewUrl)
          setReferencePreviewUrl(null)
        }
        setChipReference(false)
        return
      }

      if (!file.type.startsWith('image/')) {
        setError('Upload a PNG, JPG, or WEBP reference image.')
        setChipReference(false)
        event.target.value = ''
        return
      }

      if (file.size > 25 * 1024 * 1024) {
        setError('Image too large. Keep under 25MB.')
        setChipReference(false)
        event.target.value = ''
        return
      }

      setError(null)
      setReferenceFile(file)
      setChipReference(true)
      if (referencePreviewUrl) {
        URL.revokeObjectURL(referencePreviewUrl)
      }
      setReferencePreviewUrl(URL.createObjectURL(file))
    },
    [referencePreviewUrl]
  )

  const clearReference = useCallback(() => {
    setReferenceFile(null)
    if (referencePreviewUrl) {
      URL.revokeObjectURL(referencePreviewUrl)
      setReferencePreviewUrl(null)
    }
    setChipReference(false)
    if (referenceInputRef.current) {
      referenceInputRef.current.value = ''
    }
  }, [referencePreviewUrl])

  useEffect(() => {
    return () => {
      if (referencePreviewUrl) URL.revokeObjectURL(referencePreviewUrl)
    }
  }, [referencePreviewUrl])

  const selectedClip = useMemo(
    () => clips.find((clip) => clip.id === selectedClipId) ?? null,
    [clips, selectedClipId]
  )

  const stats = useMemo(() => {
    const total = clips.length
    const ready = clips.filter((clip) => clip.status === 'ready').length
    const averageDuration =
      total > 0 ? Math.round(clips.reduce((sum, clip) => sum + clip.duration, 0) / total) : 0

    return { total, ready, averageDuration }
  }, [clips])

  const resetPendingGeneration = useCallback(() => {
    if (generationTimeoutRef.current) {
      clearTimeout(generationTimeoutRef.current)
      generationTimeoutRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      resetPendingGeneration()
    }
  }, [resetPendingGeneration])

  const createPoster = useCallback(() => {
    const seed = Math.floor(Math.random() * 10_000)
    return `https://picsum.photos/seed/ttv-${seed}/960/540`
  }, [])

  const handleGenerate = useCallback(() => {
    if (!prompt.trim()) {
      setError('Describe your scene so we know what to animate.')
      return
    }

    setError(null)
    setIsGenerating(true)

    const id = `${Date.now()}`
    const newClip: GeneratedClip = {
      id,
      prompt,
      url: SAMPLE_VIDEO,
      poster: createPoster(),
      duration,
      resolutionId,
      frameRate,
      styleId,
      motionId,
      createdAt: Date.now(),
      status: 'processing',
    }

    setClips((prev) => [newClip, ...prev])
    setSelectedClipId(id)

    resetPendingGeneration()
    generationTimeoutRef.current = setTimeout(() => {
      setClips((prev) =>
        prev.map((clip) => (clip.id === id ? { ...clip, status: 'ready' } : clip))
      )
      setIsGenerating(false)
    }, 1200)
  }, [createPoster, duration, frameRate, motionId, prompt, resetPendingGeneration, resolutionId, styleId])

  const toggleSoundtrack = useCallback(() => {
    setIncludeSoundtrack((prev) => !prev)
  }, [])

  const handleDownload = useCallback((clip: GeneratedClip) => {
    const link = document.createElement('a')
    link.href = clip.url
    link.download = `clip-${clip.id}.mp4`
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }, [])

  const formatTimestamp = useCallback((timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }, [])

  const canGenerate = prompt.trim().length > 0 && !isGenerating
  const hasReferencePreview = Boolean(chipReference && referenceFile && referencePreviewUrl)
  const activeRatio = useMemo(() => {
    return COMPOSER_RATIOS.find((ratio) => ratio.resolutionId === resolutionId) ?? COMPOSER_RATIOS[0]
  }, [resolutionId])
  const selectedModel = useMemo(
    () => VIDEO_MODELS.find((model) => model.id === videoModelId) ?? VIDEO_MODELS[0],
    [videoModelId]
  )

  return (
    <>
      <div className="min-h-screen bg-[#f7f8ff] text-[#1c2451]">
        <div className="mx-auto max-w-7xl px-4 py-6 md:px-8">
          <header className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-white shadow-sm border border-[#e2e7ff]">
                <Clapperboard className="h-5 w-5 text-[#4a6cff]" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-[#1c2451]">Text to Video</h1>
                <p className="text-xs text-[#7d89b8]">Generate storyboard clips from a prompt.</p>
              </div>
            </div>

            <nav className="flex items-center gap-2 rounded-full border border-[#e2e7ff] bg-white px-2 py-1 shadow-sm">
              <button
                type="button"
                onClick={() => setActiveNavTab('home')}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold uppercase tracking-[0.24em] transition',
                  activeNavTab === 'home' ? 'bg-[#edf1ff] text-[#1c2451]' : 'text-[#7f8ab5] hover:text-[#1c2451]'
                )}
              >
                <Home className="h-4 w-4" /> Home
              </button>
              <button
                type="button"
                onClick={() => setActiveNavTab('history')}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold uppercase tracking-[0.24em] transition',
                  activeNavTab === 'history' ? 'bg-[#edf1ff] text-[#1c2451]' : 'text-[#7f8ab5] hover:text-[#1c2451]'
                )}
              >
                <History className="h-4 w-4" /> History
              </button>
              <button
                type="button"
                onClick={() => setActiveNavTab('public')}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold uppercase tracking-[0.24em] transition',
                  activeNavTab === 'public' ? 'bg-[#edf1ff] text-[#1c2451]' : 'text-[#7f8ab5] hover:text-[#1c2451]'
                )}
              >
                <Users className="h-4 w-4" /> Public
              </button>
            </nav>
          </header>

          <div className="mt-6 flex min-h-[calc(100vh-140px)] overflow-hidden rounded-[26px] border border-[#e2e7ff] bg-white shadow-[0_24px_60px_rgba(74,96,144,0.12)]">
            <main className="relative flex-1 overflow-hidden">
              <div className="h-full overflow-y-auto px-6 pb-32 pt-8 sm:px-10 lg:px-12">
                {activeNavTab === 'home' ? (
                  <div className="mx-auto w-full max-w-4xl space-y-6">
                    {selectedClip ? (
                      <div className="overflow-hidden rounded-[26px] border border-[#dfe5ff] bg-white shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                        <video
                          key={selectedClip.id}
                          src={selectedClip.url}
                          poster={selectedClip.poster}
                          controls
                          preload="metadata"
                          className="aspect-video w-full bg-black"
                        />
                        <div className="px-6 py-5">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[#8b96c1]">
                              {RESOLUTIONS.find((r) => r.id === selectedClip.resolutionId)?.dimensions} • {selectedClip.frameRate}fps • {selectedClip.duration}s
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              className="rounded-full border border-[#dfe5ff] bg-[#f8f9ff] text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                              onClick={() => handleDownload(selectedClip)}
                            >
                              <Download className="mr-2 h-4 w-4" /> Download
                            </Button>
                          </div>
                          <p className="mt-3 text-sm text-[#354070]">{selectedClip.prompt}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center rounded-[26px] border border-dashed border-[#d8dfff] bg-gradient-to-br from-white via-[#f5f7ff] to-white px-8 py-16 text-center text-sm text-[#7e88b4]">
                        <Video className="mb-4 h-10 w-10 text-[#4a6cff]" />
                        <p className="max-w-sm text-[13px] leading-relaxed">Generate a clip to preview it here.</p>
                      </div>
                    )}

                    <div className="rounded-[26px] border border-[#dfe5ff] bg-white shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                      <div className="flex items-center justify-between px-6 py-5">
                        <h2 className="text-sm font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Storyboard queue</h2>
                        <div className="text-xs text-[#7d89b8]">{stats.ready}/{stats.total} ready</div>
                      </div>
                      <div className="border-t border-[#eef1ff] p-6">
                        {clips.length === 0 ? (
                          <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-[#cdd6ff] bg-[#f8faff] px-6 py-10 text-center text-sm text-[#576193]">
                            <Sparkles className="h-6 w-6 text-[#4a6cff]" />
                            No clips yet. Enter a prompt and generate your first draft.
                          </div>
                        ) : (
                          <div className="grid gap-4">
                            {clips.map((clip) => {
                              const isActive = clip.id === selectedClipId
                              const styleMeta = STYLE_PRESETS.find((preset) => preset.id === clip.styleId)
                              const motionMeta = MOTION_PRESETS.find((preset) => preset.id === clip.motionId)

                              return (
                                <div
                                  key={clip.id}
                                  className={cn(
                                    'grid gap-4 rounded-2xl border px-4 py-4 transition md:grid-cols-[220px_minmax(0,1fr)]',
                                    isActive
                                      ? 'border-[#4a6cff] bg-[#f1f4ff] shadow-[0_18px_32px_rgba(74,108,255,0.14)]'
                                      : 'border-[#e1e6ff] bg-white hover:border-[#cdd6ff]'
                                  )}
                                >
                                  <button
                                    type="button"
                                    onClick={() => setSelectedClipId(clip.id)}
                                    className="group relative overflow-hidden rounded-xl"
                                  >
                                    <img
                                      src={clip.poster}
                                      alt="Storyboard preview frame"
                                      className="h-full w-full object-cover transition group-hover:scale-105"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
                                    <div className="absolute bottom-3 left-3 flex items-center gap-2 text-xs font-semibold text-white">
                                      <Video className="h-4 w-4" /> {clip.duration}s
                                    </div>
                                    <div className="absolute top-3 right-3 rounded-full bg-white/80 px-3 py-1 text-[11px] font-semibold text-[#1d2d68]">
                                      {clip.status === 'ready' ? 'Ready' : 'Rendering'}
                                    </div>
                                  </button>

                                  <div className="flex flex-col justify-between gap-4">
                                    <div className="space-y-3 text-sm text-[#1c2554]">
                                      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.22em] text-[#6c78a0]">
                                        <span>{RESOLUTIONS.find((option) => option.id === clip.resolutionId)?.label ?? 'Custom'}</span>
                                        <span>•</span>
                                        <span>{clip.frameRate} fps</span>
                                        <span>•</span>
                                        <span>{motionMeta?.badge}</span>
                                      </div>
                                      <p className="text-sm leading-relaxed text-[#354070]">{clip.prompt}</p>
                                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5e6aa0]">
                                        <span className="rounded-full bg-[#eef2ff] px-3 py-1 font-semibold text-[#1d2d68]">
                                          {styleMeta?.title ?? 'Custom look'}
                                        </span>
                                        <span>{motionMeta?.title}</span>
                                        <span>•</span>
                                        <span>{formatTimestamp(clip.createdAt)}</span>
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap gap-3">
                                      <Button
                                        type="button"
                                        variant="outline"
                                        className="border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]"
                                        onClick={() => handleDownload(clip)}
                                      >
                                        <Download className="mr-2 h-4 w-4" />
                                        Download
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        className="text-[#4a6cff] hover:bg-[#eef2ff]"
                                        onClick={() => setSelectedClipId(clip.id)}
                                      >
                                        Focus
                                      </Button>
                                    </div>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : null}

                {activeNavTab === 'history' ? (
                  <div className="mx-auto w-full max-w-4xl space-y-6">
                    <div className="rounded-[26px] border border-[#dfe5ff] bg-white shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                      <div className="flex items-center justify-between px-6 py-5">
                        <h2 className="text-sm font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">History</h2>
                        <div className="text-xs text-[#7d89b8]">{stats.total} total</div>
                      </div>
                      <div className="border-t border-[#eef1ff] p-6">
                        {clips.length === 0 ? (
                          <div className="flex flex-col items-center justify-center rounded-[26px] border border-dashed border-[#d8dfff] bg-gradient-to-br from-white via-[#f5f7ff] to-white px-8 py-16 text-center text-sm text-[#7e88b4]">
                            <History className="mb-4 h-10 w-10 text-[#4a6cff]" />
                            <p className="max-w-sm text-[13px] leading-relaxed">No clips yet. Generate your first draft to populate history.</p>
                          </div>
                        ) : (
                          <div className="grid gap-4">
                            {clips.map((clip) => (
                              <div
                                key={clip.id}
                                className="flex items-center justify-between gap-4 rounded-2xl border border-[#e1e6ff] bg-white px-4 py-4"
                              >
                                <div className="flex min-w-0 items-center gap-4">
                                  <div className="h-16 w-28 overflow-hidden rounded-xl border border-[#dfe5ff] bg-[#f5f7ff]">
                                    <img src={clip.poster} alt="Poster" className="h-full w-full object-cover" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-semibold text-[#1c2451]">{clip.prompt}</div>
                                    <div className="mt-1 text-xs text-[#7d89b8]">
                                      {formatTimestamp(clip.createdAt)} • {clip.duration}s • {clip.frameRate}fps
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    className="rounded-full border border-[#dfe5ff] bg-[#f8f9ff] text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                                    onClick={() => setSelectedClipId(clip.id)}
                                  >
                                    Focus
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    className="rounded-full border border-[#dfe5ff] bg-[#f8f9ff] text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                                    onClick={() => handleDownload(clip)}
                                  >
                                    <Download className="mr-2 h-4 w-4" /> Download
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : null}

                {activeNavTab === 'public' ? (
                  <div className="mx-auto w-full max-w-4xl">
                    <div className="rounded-[26px] border border-[#dfe5ff] bg-white shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                      <div className="px-6 py-10 text-center">
                        <Users className="mx-auto h-10 w-10 text-[#4a6cff]" />
                        <h2 className="mt-4 text-lg font-semibold text-[#1c2451]">Public</h2>
                        <p className="mt-2 text-sm text-[#7d89b8]">Public feed for clips can live here (TTI-style gallery).</p>
                      </div>
                    </div>
                  </div>
                ) : null}

                {error ? (
                  <div className="mt-6 rounded-2xl border border-[#ffd8d8] bg-[#fff2f2] px-4 py-3 text-sm text-[#c83636]">
                    {error}
                  </div>
                ) : null}
              </div>

              <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-5 pointer-events-none">
                <div className="pointer-events-auto ml-10 w-full max-w-4xl space-y-3">
                  {hasReferencePreview ? (
                    <div className="inline-flex max-w-xs items-center gap-2 rounded-full border border-[#dfe5ff] bg-white/95 px-2.5 py-1.5 text-[10px] text-[#1c2451] shadow-sm">
                      <div className="relative h-7 w-7 overflow-hidden rounded-lg border border-[#dfe5ff] bg-[#f5f7ff]">
                        <img src={referencePreviewUrl as string} alt="Reference preview" className="h-full w-full object-cover" />
                      </div>
                      <span className="min-w-0 truncate text-[10px] font-medium">{referenceFile?.name ?? ''}</span>
                      <button
                        type="button"
                        onClick={clearReference}
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#f4f6ff] text-[#8b96c1] transition hover:bg-[#e4e8ff] hover:text-[#4a6cff]"
                        aria-label="Remove reference"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : null}

                  <div className="relative w-full rounded-3xl border border-[#dfe5ff] bg-white px-6 pb-3.5 pt-3.5 shadow-[0_20px_46px_rgba(74,96,144,0.16)]">
                    <div className="flex items-start gap-2.5">
                      <textarea
                        className="flex-1 resize-none overflow-y-auto bg-transparent px-1 text-[15px] leading-relaxed text-[#1c2451] outline-none placeholder:text-[#94a0c7]"
                        placeholder="Describe a video..."
                        value={prompt}
                        onChange={(event) => {
                          setPrompt(event.target.value)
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
                            handleGenerate()
                          }
                        }}
                      />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between text-[12px] text-[#6f7ba6]">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => referenceInputRef.current?.click()}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition',
                            chipReference ? 'bg-[#edf1ff] text-[#1c2451] font-semibold' : 'text-[#7f8ab5] hover:text-[#1c2451]'
                          )}
                        >
                          <Upload className="h-4 w-4" /> Reference
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPrompt(
                              'Slow dolly through a rain-soaked city alley at midnight, neon signage reflecting on puddles, lone jazz saxophonist, cinematic lighting'
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[#7f8ab5] transition hover:text-[#1c2451]"
                        >
                          <Upload className="h-4 w-4" /> Sample
                        </button>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="inline-flex items-center gap-2.5 rounded-full border border-[#dfe5ff] bg-white/90 px-3.5 py-1.5 text-left text-[12px] font-medium text-[#4a567f] shadow-sm transition hover:border-[#c9d2ff] hover:text-[#1c2451]"
                            >
                              <span
                                className={cn(
                                  'flex items-center justify-center rounded-md border border-[#dfe5ff] bg-gradient-to-br from-[#f4f6ff] via-white to-[#e6edff] shadow-sm',
                                  activeRatio?.orientation === 'landscape'
                                    ? 'h-4 w-6'
                                    : activeRatio?.orientation === 'portrait'
                                      ? 'h-6 w-4'
                                      : 'h-5 w-5'
                                )}
                              />
                              <span className="flex flex-col leading-tight">
                                <span className="text-[12px] font-semibold text-[#1c2451]">{activeRatio?.id ?? '16:9'}</span>
                                <span className="text-[10px] font-normal text-[#8b96c1]">Ratio</span>
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 text-[#a3add3] rotate-90" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="start"
                            sideOffset={8}
                            className="w-72 rounded-2xl border border-[#dfe5ff] bg-white/95 p-2 text-[#4b557c] shadow-xl backdrop-blur"
                          >
                            {COMPOSER_RATIOS.map((ratio) => (
                              <DropdownMenuItem
                                key={ratio.id}
                                onSelect={() => setResolutionId(ratio.resolutionId)}
                                className={cn(
                                  'group flex items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[11px] outline-none transition',
                                  ratio.resolutionId === resolutionId
                                    ? 'bg-[#edf1ff] text-[#1c2451]'
                                    : 'hover:bg-[#f4f6ff] hover:text-[#1c2451]'
                                )}
                              >
                                <span
                                  className={cn(
                                    'flex items-center justify-center rounded-md border border-[#dfe5ff] bg-gradient-to-br from-[#f4f6ff] via-white to-[#dbe4ff] shadow-sm transition group-hover:from-[#e9edff] group-hover:to-white',
                                    ratio.orientation === 'landscape'
                                      ? 'h-6 w-10'
                                      : ratio.orientation === 'portrait'
                                        ? 'h-10 w-6'
                                        : 'h-7 w-7'
                                  )}
                                />
                                <div className="flex flex-1 flex-col leading-tight">
                                  <span className="text-[13px] font-semibold text-[#1c2451]">{ratio.id}</span>
                                  <span className="text-[11px] font-medium text-[#4a6cff]">{ratio.label}</span>
                                  <span className="text-[10px] text-[#8c96bd]">{RESOLUTIONS.find((r) => r.id === ratio.resolutionId)?.dimensions}</span>
                                </div>
                                {ratio.resolutionId === resolutionId ? (
                                  <span className="ml-auto inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#4a6cff]/10 text-[#4a6cff]">
                                    <span className="h-2 w-2 rounded-full bg-[#4a6cff]" />
                                  </span>
                                ) : null}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      <div className="ml-auto flex items-center gap-2">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="inline-flex items-center gap-2.5 rounded-full border border-[#dfe5ff] bg-white/90 px-3.5 py-1.5 text-left text-[11px] font-medium text-[#4a567f] shadow-sm transition hover:border-[#c9d2ff] hover:text-[#1c2451]"
                              aria-label="Select model"
                            >
                              <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border border-[#dfe5ff] bg-white text-[10px] font-semibold text-[#4a6cff]">
                                <Sparkles className="h-4 w-4" />
                              </span>
                              <span className="flex flex-col leading-tight text-left">
                                <span className="max-w-[120px] truncate text-[11px] font-semibold text-[#1c2451]">
                                  {selectedModel?.label ?? 'Select model'}
                                </span>
                                <span className="text-[9px] font-normal text-[#8b96c1]">Model</span>
                              </span>
                              <ChevronRight className="h-3 w-3 text-[#a3add3] rotate-90" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            sideOffset={8}
                            className="w-72 rounded-2xl border border-[#dfe5ff] bg-white/95 p-2 text-[#4b557c] shadow-xl backdrop-blur"
                          >
                            {VIDEO_MODELS.map((model) => (
                              <DropdownMenuItem
                                key={model.id}
                                onSelect={() => setVideoModelId(model.id)}
                                className={cn(
                                  'flex items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[11px] outline-none transition',
                                  model.id === videoModelId
                                    ? 'bg-[#edf1ff] text-[#1c2451]'
                                    : 'hover:bg-[#f4f6ff] hover:text-[#1c2451]'
                                )}
                              >
                                <span className="mt-0.5 flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border border-[#dfe5ff] bg-white">
                                  <Sparkles className="h-4 w-4 text-[#4a6cff]" />
                                </span>
                                <span className="text-[12px] font-semibold text-[#1c2451]">{model.label}</span>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>

                        <button
                          type="button"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#dfe5ff] bg-white text-[#1c2451] shadow-sm transition hover:bg-[#f4f6ff]"
                        >
                          <Mic className="h-3.5 w-3.5" />
                        </button>
                        <Button
                          type="button"
                          onClick={handleGenerate}
                          disabled={!canGenerate}
                          className={cn(
                            'flex h-11 w-11 items-center justify-center rounded-full text-base font-semibold text-white shadow-[0_14px_32px_rgba(74,108,255,0.32)] transition',
                            canGenerate ? 'bg-[#4a6cff] hover:bg-[#2f3fa0]' : 'bg-[#aeb9e3] cursor-not-allowed'
                          )}
                          title={prompt.trim() ? 'Generate (⌘/Ctrl + Enter)' : 'Enter a prompt first'}
                          aria-label="Generate"
                        >
                          {isGenerating ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-7 w-7" />}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <input
                ref={referenceInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleReferenceFileChange}
              />
            </main>

            {activeNavTab === 'home' ? (
              <aside
                className="relative shrink-0 border-l border-[#e2e7ff] bg-white text-[#1c2451]"
                style={{ width: rightSidebarOpen ? 420 : 72 }}
              >
                <div className="flex h-full flex-col">
                  <div
                    className={cn(
                      'flex items-center justify-between border-b border-[#eef1ff] px-6 py-5',
                      !rightSidebarOpen && 'px-3 justify-center'
                    )}
                  >
                    {rightSidebarOpen ? (
                      <h2 className="text-sm font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Controls</h2>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setRightSidebarOpen((v) => !v)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#dfe5ff] text-[#4a5bb9] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                      aria-label={rightSidebarOpen ? 'Collapse controls panel' : 'Expand controls panel'}
                    >
                      {rightSidebarOpen ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                    </button>
                  </div>

                  {rightSidebarOpen ? (
                    <div className="flex-1 overflow-y-auto px-6 pb-32">
                      <div className="mt-6 space-y-6">
                        <div className="rounded-[26px] border border-[#e2e7ff] bg-white p-5 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                          <div className="flex items-center gap-3 text-[#1c2451]">
                            <SlidersHorizontal className="h-5 w-5 text-[#4a6cff]" />
                            <h3 className="text-sm font-semibold">Look & motion</h3>
                          </div>

                          <div className="mt-4 space-y-3">
                            {STYLE_PRESETS.map((preset) => {
                              const isActive = preset.id === styleId
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => setStyleId(preset.id)}
                                  className={cn(
                                    'w-full rounded-2xl border px-4 py-4 text-left transition',
                                    isActive
                                      ? 'border-[#4a6cff] bg-[#f1f4ff] shadow-[0_14px_28px_rgba(74,108,255,0.12)]'
                                      : 'border-[#e3e8ff] bg-[#f8faff] hover:border-[#cdd6ff] hover:bg-white'
                                  )}
                                >
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-sm font-semibold text-[#17244f]">{preset.title}</span>
                                    <span className={cn('inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold text-white', preset.accent)}>
                                      <Film className="mr-1 h-3.5 w-3.5" /> Style
                                    </span>
                                  </div>
                                  <p className="mt-2 text-xs leading-relaxed text-[#59659b]">{preset.description}</p>
                                </button>
                              )
                            })}
                          </div>

                          <div className="mt-5 space-y-3">
                            {MOTION_PRESETS.map((preset) => {
                              const isActive = preset.id === motionId
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => setMotionId(preset.id)}
                                  className={cn(
                                    'w-full rounded-2xl border px-4 py-4 text-left transition',
                                    isActive
                                      ? 'border-[#4a6cff] bg-[#f1f4ff] shadow-[0_14px_28px_rgba(74,108,255,0.12)]'
                                      : 'border-[#e3e8ff] bg-[#f8faff] hover:border-[#cdd6ff] hover:bg-white'
                                  )}
                                >
                                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.22em] text-[#6c78a0]">
                                    {preset.badge}
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  </div>
                                  <p className="mt-3 text-sm font-semibold text-[#17244f]">{preset.title}</p>
                                  <p className="mt-2 text-xs leading-relaxed text-[#59659b]">{preset.description}</p>
                                </button>
                              )
                            })}
                          </div>
                        </div>

                        <div className="rounded-[26px] border border-[#e2e7ff] bg-white p-5 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                          <div className="flex items-center justify-between text-sm text-[#17244f]">
                            <span className="font-semibold">Duration</span>
                            <span className="text-xs text-[#5d6796]">{duration}s</span>
                          </div>
                          <Slider
                            min={3}
                            max={18}
                            step={1}
                            value={[duration]}
                            onValueChange={(value) => setDuration(value[0] ?? 8)}
                            className="mt-4 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e1e6ff] [&>[data-slider-range]]:bg-[#4a6cff]"
                          />

                          <div className="mt-5 flex flex-wrap gap-2">
                            {[24, 30, 48].map((fps) => (
                              <button
                                key={fps}
                                type="button"
                                onClick={() => setFrameRate(fps)}
                                className={cn(
                                  'rounded-xl border px-3 py-2 text-sm font-semibold transition',
                                  fps === frameRate
                                    ? 'border-[#4a6cff] bg-[#eef2ff] text-[#1d2d68] shadow-[0_10px_18px_rgba(74,108,255,0.12)]'
                                    : 'border-[#dfe4ff] text-[#5c6999] hover:border-[#cdd6ff] hover:bg-white'
                                )}
                              >
                                {fps} fps
                              </button>
                            ))}
                          </div>

                          <div className="mt-5 flex flex-wrap gap-2">
                            {RESOLUTIONS.map((option) => {
                              const active = option.id === resolutionId
                              return (
                                <button
                                  key={option.id}
                                  type="button"
                                  onClick={() => setResolutionId(option.id)}
                                  className={cn(
                                    'rounded-xl border px-3 py-2 text-sm transition',
                                    active
                                      ? 'border-[#4a6cff] bg-[#ecf1ff] text-[#17244f] shadow-[0_12px_20px_rgba(74,108,255,0.12)]'
                                      : 'border-[#dde4ff] text-[#56649a] hover:border-[#cdd6ff] hover:bg-white'
                                  )}
                                >
                                  <span className="font-semibold">{option.label}</span>
                                </button>
                              )
                            })}
                          </div>

                          <div className="mt-5">
                            <button
                              type="button"
                              onClick={toggleSoundtrack}
                              className={cn(
                                'w-full rounded-2xl border px-4 py-3 text-xs font-semibold uppercase tracking-[0.2em] transition',
                                includeSoundtrack
                                  ? 'border-[#4a6cff] bg-[#eff3ff] text-[#1d2d68]'
                                  : 'border-[#d7defc] bg-white text-[#6a74a6] hover:border-[#c4cdfb]'
                              )}
                            >
                              {includeSoundtrack ? 'Audio Bed Enabled' : 'Audio Bed Muted'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </aside>
            ) : null}
          </div>
        </div>
      </div>
    </>
  )
}
