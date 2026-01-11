'use client'

/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  History,
  Home,
  Loader2,
  Mic,
  Sparkles,
  Upload,
  Users,
  Video,
  Wand2,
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

type NavTabKey = 'home' | 'history' | 'public'

type ComposerRatioOption = {
  id: string
  label: string
}

const COMPOSER_RATIOS: ComposerRatioOption[] = [
  { id: '16:9', label: 'Landscape' },
  { id: '1:1', label: 'Square' },
]

type VideoModelOption = {
  id: string
  label: string
}

const VIDEO_MODELS: VideoModelOption[] = [
  { id: 'caption-clean-v1', label: 'CaptionClean v1' },
  { id: 'caption-clean-v2', label: 'CaptionClean v2' },
]

type CleanResult = {
  id: string
  url: string
  poster: string
  createdAt: number
  status: 'processing' | 'ready'
  strength: number
  feather: number
  modelId: string
  ratioId: string
}

const SAMPLE_RENDER = 'https://storage.googleapis.com/coverr-main/mp4/Footboys.mp4'

export default function CaptionRemoverPage() {
  const [assistInput, setAssistInput] = useState('')
  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [sourceUrl, setSourceUrl] = useState<string | null>(null)

  const [results, setResults] = useState<CleanResult[]>([])
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null)

  const [strength, setStrength] = useState<number>(0.7)
  const [feather, setFeather] = useState<number>(0.5)

  const [activeNavTab, setActiveNavTab] = useState<NavTabKey>('home')
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true)

  const [chipReference, setChipReference] = useState<boolean>(false)
  const [chipEnhance, setChipEnhance] = useState<boolean>(false)
  const [composerRatioId, setComposerRatioId] = useState<string>(COMPOSER_RATIOS[0]?.id ?? '16:9')
  const [videoModelId, setVideoModelId] = useState<string>(VIDEO_MODELS[0]?.id ?? 'caption-clean-v1')

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sourceInputRef = useRef<HTMLInputElement | null>(null)

  const revokeSource = useCallback((url: string | null) => {
    if (url) URL.revokeObjectURL(url)
  }, [])

  useEffect(() => {
    return () => {
      revokeSource(sourceUrl)
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [revokeSource, sourceUrl])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem('caption_remover_right_sidebar_open')
      if (raw === '0') setRightSidebarOpen(false)
    } catch {}
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem('caption_remover_right_sidebar_open', rightSidebarOpen ? '1' : '0')
    } catch {}
  }, [rightSidebarOpen])

  const selectedResult = useMemo(() => {
    return results.find((item) => item.id === selectedResultId) ?? null
  }, [results, selectedResultId])

  const processSource = useCallback(
    (file: File | null) => {
      if (!file) return false

      if (!file.type.startsWith('video/')) {
        return false
      }
      if (file.size > 150 * 1024 * 1024) {
        return false
      }

      setSourceFile(file)
      setChipReference(true)
      revokeSource(sourceUrl)
      setSourceUrl(URL.createObjectURL(file))
      return true
    },
    [revokeSource, sourceUrl]
  )

  const handleUpload: React.ChangeEventHandler<HTMLInputElement> = useCallback(
    (event) => {
      const file = event.target.files?.[0] ?? null
      const accepted = processSource(file)
      if (accepted) {
        event.target.value = ''
      }
    },
    [processSource]
  )

  const handleDrop: React.DragEventHandler<HTMLDivElement> = useCallback(
    (event) => {
      event.preventDefault()
      const file = event.dataTransfer.files?.[0] ?? null
      processSource(file)
    },
    [processSource]
  )

  const clearSource = useCallback(() => {
    setSourceFile(null)
    setChipReference(false)
    revokeSource(sourceUrl)
    setSourceUrl(null)
    if (sourceInputRef.current) {
      sourceInputRef.current.value = ''
    }
  }, [revokeSource, sourceUrl])

  const buildPoster = useCallback(() => {
    const seed = Math.floor(Math.random() * 10_000)
    return `https://picsum.photos/seed/caption-${seed}/960/540`
  }, [])

  const handleGenerate = useCallback(() => {
    if (!sourceUrl && !sourceFile) {
      return
    }

    const id = `${Date.now()}`
    const next: CleanResult = {
      id,
      url: SAMPLE_RENDER,
      poster: buildPoster(),
      createdAt: Date.now(),
      status: 'processing',
      strength,
      feather,
      modelId: videoModelId,
      ratioId: composerRatioId,
    }

    setResults((prev) => [next, ...prev])
    setSelectedResultId(id)

    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      setResults((prev) => prev.map((item) => (item.id === id ? { ...item, status: 'ready' } : item)))
    }, 1400)
  }, [buildPoster, composerRatioId, feather, sourceFile, sourceUrl, strength, videoModelId])

  const handleDownload = useCallback((item: CleanResult) => {
    const link = document.createElement('a')
    link.href = item.url
    link.download = `caption-remover-${item.id}.mp4`
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }, [])

  const canGenerate = useMemo(() => {
    return Boolean(sourceUrl) && Boolean(sourceFile || sourceUrl)
  }, [sourceFile, sourceUrl])

  const activeRatio = useMemo(() => {
    return COMPOSER_RATIOS.find((entry) => entry.id === composerRatioId) ?? COMPOSER_RATIOS[0]
  }, [composerRatioId])

  const aspectMeta = useMemo(() => {
    const id = composerRatioId
    const orientation = id === '1:1' ? 'square' : 'landscape'
    return { id, label: activeRatio?.label ?? id, orientation }
  }, [activeRatio?.label, composerRatioId])

  const selectedModel = useMemo(() => {
    return VIDEO_MODELS.find((entry) => entry.id === videoModelId) ?? VIDEO_MODELS[0]
  }, [videoModelId])

  const formatTime = useCallback((timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }, [])

  return (
    <div className="min-h-screen bg-[#f5f7ff]">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 pb-24 pt-6 md:px-8">
        <header className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-7 shadow-[0_24px_48px_rgba(88,112,255,0.12)]">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#e8efff] px-3 py-1 text-xs font-semibold text-[#2d6bff]">
                <Wand2 className="h-4 w-4" />
                Caption Remover
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#131c45] sm:text-3xl">Remove burned-in captions</h1>
              <p className="text-sm leading-relaxed text-[#4f5c90]">
                Upload a clip, tune the cleanup strength, and export a caption-free draft.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-full bg-[#f3f6ff] p-1 text-sm">
              <button
                type="button"
                onClick={() => setActiveNavTab('home')}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full px-4 py-2 font-semibold transition',
                  activeNavTab === 'home' ? 'bg-white text-[#1c2554] shadow-sm' : 'text-[#54619b] hover:bg-white/60'
                )}
              >
                <Home className="h-4 w-4" /> Home
              </button>
              <button
                type="button"
                onClick={() => setActiveNavTab('history')}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full px-4 py-2 font-semibold transition',
                  activeNavTab === 'history' ? 'bg-white text-[#1c2554] shadow-sm' : 'text-[#54619b] hover:bg-white/60'
                )}
              >
                <History className="h-4 w-4" /> History
              </button>
              <button
                type="button"
                onClick={() => setActiveNavTab('public')}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full px-4 py-2 font-semibold transition',
                  activeNavTab === 'public' ? 'bg-white text-[#1c2554] shadow-sm' : 'text-[#54619b] hover:bg-white/60'
                )}
              >
                <Users className="h-4 w-4" /> Public
              </button>
            </div>
          </div>
        </header>

        <div className="flex gap-6">
          <div className="min-w-0 flex-1 space-y-6">
            {activeNavTab !== 'home' ? (
              <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-10 shadow-[0_18px_36px_rgba(17,24,39,0.08)]">
                <div className="mx-auto max-w-lg text-center">
                  <div className="text-sm font-semibold text-[#2d6bff]">{activeNavTab === 'history' ? 'History' : 'Public'}</div>
                  <h2 className="mt-2 text-2xl font-semibold text-[#131e47]">Nothing here yet</h2>
                  <p className="mt-2 text-sm text-[#5a6696]">Process a clip from the Home tab to populate this feed.</p>
                </div>
              </div>
            ) : (
              <>
                <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-[0_18px_36px_rgba(17,24,39,0.08)]">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-semibold text-[#131e47]">Preview</h2>
                      <p className="text-sm text-[#59659b]">Compare the original clip and cleaned draft.</p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="border-[#c9d4ff] text-[#23316a] hover:bg-[#edf1ff]"
                      onClick={() => setRightSidebarOpen((prev) => !prev)}
                    >
                      {rightSidebarOpen ? <ChevronRight className="mr-2 h-4 w-4" /> : <ChevronLeft className="mr-2 h-4 w-4" />}
                      {rightSidebarOpen ? 'Hide controls' : 'Show controls'}
                    </Button>
                  </div>

                  <div className="mt-5">
                    {selectedResult?.status === 'ready' ? (
                      <video
                        key={selectedResult.id}
                        src={selectedResult.url}
                        poster={selectedResult.poster}
                        controls
                        preload="metadata"
                        className="aspect-video w-full overflow-hidden rounded-2xl border border-[#d7defc] bg-black"
                      />
                    ) : sourceUrl ? (
                      <div className="relative overflow-hidden rounded-2xl border border-[#d7defc] bg-black">
                        <video
                          key={sourceUrl}
                          src={sourceUrl}
                          controls
                          preload="metadata"
                          className="aspect-video w-full"
                        />
                        {selectedResult?.status === 'processing' ? (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                            <div className="inline-flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-sm font-semibold text-[#1d2d68]">
                              <Loader2 className="h-4 w-4 animate-spin" /> Processing…
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <div
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={handleDrop}
                        className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[#bfc8ff] bg-[#f7f9ff] px-6 py-14 text-center text-sm text-[#4e5b8e]"
                      >
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#e8edff] text-[#2d6bff] shadow-inner">
                          <Video className="h-8 w-8" />
                        </div>
                        <div>
                          <p className="font-semibold text-[#1c2554]">Upload a video to start</p>
                          <p className="mt-1 text-xs text-[#5e6aa0]">MP4, MOV, WEBM • up to 150MB</p>
                        </div>
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#cdd4ff] px-4 py-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#1d2d68] transition hover:bg-[#eef2ff]">
                          Browse files
                          <input ref={sourceInputRef} type="file" accept="video/*" onChange={handleUpload} className="hidden" />
                        </label>
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-[0_18px_36px_rgba(17,24,39,0.08)]">
                  <div className="flex items-center justify-between text-sm text-[#1b2753]">
                    <h3 className="text-lg font-semibold">Processed drafts</h3>
                    <span className="text-xs text-[#5e6aa0]">Newest first</span>
                  </div>

                  {results.length === 0 ? (
                    <div className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-dashed border-[#cdd4ff] bg-[#f8faff] px-6 py-10 text-center text-sm text-[#59659b]">
                      <Sparkles className="h-6 w-6 text-[#2d6bff]" />
                      No drafts yet. Upload a clip and generate your first pass.
                    </div>
                  ) : (
                    <div className="mt-6 grid gap-4">
                      {results.map((item) => {
                        const active = item.id === selectedResultId
                        const modelLabel = VIDEO_MODELS.find((m) => m.id === item.modelId)?.label ?? 'Model'
                        const ratioLabel = COMPOSER_RATIOS.find((r) => r.id === item.ratioId)?.label ?? 'Ratio'
                        return (
                          <div
                            key={item.id}
                            className={cn(
                              'grid gap-4 rounded-2xl border px-4 py-4 transition md:grid-cols-[220px_minmax(0,1fr)]',
                              active
                                ? 'border-[#2d6bff] bg-[#f1f4ff] shadow-[0_18px_32px_rgba(45,107,255,0.18)]'
                                : 'border-[#e1e6ff] bg-white hover:border-[#cdd4ff]'
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedResultId(item.id)}
                              className="group relative overflow-hidden rounded-xl"
                            >
                              <img
                                src={item.poster}
                                alt="Processed preview"
                                className="h-full w-full object-cover transition group-hover:scale-105"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent" />
                              <div className="absolute top-3 right-3 rounded-full bg-white/85 px-3 py-1 text-[11px] font-semibold text-[#1d2d68]">
                                {item.status === 'ready' ? 'Ready' : 'Processing'}
                              </div>
                            </button>

                            <div className="flex flex-col justify-between gap-4">
                              <div className="space-y-3 text-sm text-[#1c2554]">
                                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.22em] text-[#6c78a0]">
                                  <span>{modelLabel}</span>
                                  <span>•</span>
                                  <span>{ratioLabel}</span>
                                  <span>•</span>
                                  <span>{formatTime(item.createdAt)}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-xs text-[#5f6da3]">
                                  <span className="rounded-full bg-[#eef2ff] px-3 py-1 font-semibold text-[#1d2d68]">
                                    Strength: {Math.round(item.strength * 100)}%
                                  </span>
                                  <span className="rounded-full bg-[#eef2ff] px-3 py-1 font-semibold text-[#1d2d68]">
                                    Feather: {Math.round(item.feather * 100)}%
                                  </span>
                                </div>
                              </div>
                              <div className="flex flex-wrap gap-3">
                                <Button
                                  type="button"
                                  variant="outline"
                                  className="border-[#cdd4ff] text-[#1d2d68] hover:bg-[#eef2ff]"
                                  onClick={() => handleDownload(item)}
                                >
                                  <Download className="mr-2 h-4 w-4" />
                                  Download draft
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  className="text-[#2d6bff] hover:bg-[#eef2ff]"
                                  onClick={() => setSelectedResultId(item.id)}
                                >
                                  Focus in viewer
                                </Button>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {activeNavTab === 'home' ? (
            <aside
              className={cn(
                'hidden shrink-0 lg:block',
                rightSidebarOpen ? 'w-[360px]' : 'w-[56px]'
              )}
            >
              <div
                className={cn(
                  'sticky top-6 rounded-3xl border border-[#dfe4ff] bg-white shadow-[0_18px_36px_rgba(17,24,39,0.08)]',
                  rightSidebarOpen ? 'px-5 py-6' : 'p-2'
                )}
              >
                {rightSidebarOpen ? (
                  <div className="space-y-6">
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-semibold text-[#131e47]">Cleanup controls</h3>
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-9 w-9 rounded-full p-0 text-[#2d6bff] hover:bg-[#eef2ff]"
                          onClick={() => setRightSidebarOpen(false)}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                      <p className="mt-2 text-sm text-[#5a6696]">Tune the mask strength for burned-in captions.</p>
                    </div>

                    <div className="space-y-4 rounded-2xl border border-[#dfe4ff] bg-[#f8faff] p-5">
                      <div className="flex items-center justify-between text-sm text-[#1b2753]">
                        <span>Removal strength</span>
                        <span className="text-xs text-[#5e6aa0]">{Math.round(strength * 100)}%</span>
                      </div>
                      <Slider
                        min={0}
                        max={1}
                        step={0.05}
                        value={[strength]}
                        onValueChange={(value) => setStrength(value[0] ?? strength)}
                        className="[&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e7ff] [&>[data-slider-range]]:bg-[#2d6bff]"
                      />
                      <div className="flex items-center justify-between text-sm text-[#1b2753]">
                        <span>Edge feather</span>
                        <span className="text-xs text-[#5e6aa0]">{Math.round(feather * 100)}%</span>
                      </div>
                      <Slider
                        min={0}
                        max={1}
                        step={0.05}
                        value={[feather]}
                        onValueChange={(value) => setFeather(value[0] ?? feather)}
                        className="[&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e7ff] [&>[data-slider-range]]:bg-[#7994ff]"
                      />
                    </div>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-12 w-12 rounded-2xl p-0 text-[#2d6bff] hover:bg-[#eef2ff]"
                    onClick={() => setRightSidebarOpen(true)}
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </Button>
                )}
              </div>
            </aside>
          ) : null}
        </div>

        {activeNavTab === 'home' ? (
          <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-5 pointer-events-none">
            <div className="pointer-events-auto ml-10 w-full max-w-4xl space-y-3">
              {chipReference && sourceUrl ? (
                <div className="inline-flex max-w-xs items-center gap-2 rounded-full border border-[#dfe5ff] bg-white/95 px-2.5 py-1.5 text-[10px] text-[#1c2451] shadow-sm">
                  <div className="relative h-7 w-7 overflow-hidden rounded-lg border border-[#dfe5ff] bg-[#f5f7ff]">
                    <div className="flex h-full w-full items-center justify-center text-[#4a6cff]">
                      <Video className="h-4 w-4" />
                    </div>
                  </div>
                  <span className="min-w-0 truncate text-[10px] font-medium">{sourceFile?.name ?? ''}</span>
                  <button
                    type="button"
                    onClick={clearSource}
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
                    placeholder="Describe an edit..."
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
                        handleGenerate()
                      }
                    }}
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between text-[12px] text-[#6f7ba6]">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => sourceInputRef.current?.click()}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition',
                        chipReference ? 'bg-[#edf1ff] text-[#1c2451] font-semibold' : 'text-[#7f8ab5] hover:text-[#1c2451]'
                      )}
                    >
                      <Upload className="h-4 w-4" /> Reference
                    </button>

                    <button
                      type="button"
                      onClick={() => setChipEnhance((value) => !value)}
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
                          className="inline-flex items-center gap-2.5 rounded-full border border-[#dfe5ff] bg-white/90 px-3.5 py-1.5 text-left text-[12px] font-medium text-[#4a567f] shadow-sm transition hover:border-[#c9d2ff] hover:text-[#1c2451]"
                        >
                          <span
                            className={cn(
                              'flex items-center justify-center rounded-md border border-[#dfe5ff] bg-gradient-to-br from-[#f4f6ff] via-white to-[#e6edff] shadow-sm',
                              aspectMeta.orientation === 'landscape'
                                ? 'h-4 w-6'
                                : aspectMeta.orientation === 'square'
                                  ? 'h-5 w-5'
                                  : 'h-6 w-4'
                            )}
                          />
                          <span className="flex flex-col leading-tight">
                            <span className="text-[12px] font-semibold text-[#1c2451]">{aspectMeta.id}</span>
                            <span className="text-[10px] font-normal text-[#8b96c1]">Ratio</span>
                          </span>
                          <ChevronDown className="h-3.5 w-3.5 text-[#a3add3]" />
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
                            onSelect={() => setComposerRatioId(ratio.id)}
                            className={cn(
                              'group flex items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[11px] outline-none transition',
                              ratio.id === composerRatioId
                                ? 'bg-[#edf1ff] text-[#1c2451]'
                                : 'hover:bg-[#f4f6ff] hover:text-[#1c2451]'
                            )}
                          >
                            <span
                              className={cn(
                                'flex items-center justify-center rounded-md border border-[#dfe5ff] bg-gradient-to-br from-[#f4f6ff] via-white to-[#dbe4ff] shadow-sm transition group-hover:from-[#e9edff] group-hover:to-white',
                                ratio.id === '1:1' ? 'h-7 w-7' : 'h-6 w-10'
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
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="inline-flex items-center gap-2.5 rounded-full border border-[#dfe5ff] bg-white/90 px-3.5 py-1.5 text-left text-[11px] font-medium text-[#4a567f] shadow-sm transition hover:border-[#c9d2ff] hover:text-[#1c2451]"
                          aria-label="Select model"
                        >
                          <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border border-[#dfe5ff] bg-white text-[10px] font-semibold text-[#4a6cff]">
                            <Film className="h-4 w-4 text-[#4a6cff]" />
                          </span>
                          <span className="flex flex-col leading-tight text-left">
                            <span className="max-w-[120px] truncate text-[11px] font-semibold text-[#1c2451]">
                              {selectedModel?.label ?? 'Select model'}
                            </span>
                            <span className="text-[9px] font-normal text-[#8b96c1]">Model</span>
                          </span>
                          <ChevronDown className="h-3 w-3 text-[#a3add3]" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        sideOffset={8}
                        className="w-80 max-h-[360px] overflow-y-auto rounded-2xl border border-[#dfe5ff] bg-white/98 p-2 text-[#4b557c] shadow-xl backdrop-blur"
                      >
                        {VIDEO_MODELS.map((model) => (
                          <DropdownMenuItem
                            key={model.id}
                            onSelect={() => setVideoModelId(model.id)}
                            className={cn(
                              'flex items-start gap-3 rounded-xl px-2.5 py-2 text-left text-[11px] outline-none transition',
                              model.id === videoModelId
                                ? 'bg-[#edf1ff] text-[#1c2451]'
                                : 'hover:bg-[#f4f6ff] hover:text-[#1c2451]'
                            )}
                          >
                            <span className="mt-0.5 flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border border-[#dfe5ff] bg-white">
                              <Film className="h-4 w-4 text-[#4a6cff]" />
                            </span>
                            <div className="flex flex-1 flex-col leading-tight">
                              <span className="text-[12px] font-semibold text-[#1c2451]">{model.label}</span>
                              <span className="text-[10px] text-[#8c96bd]">ClipNarrate</span>
                            </div>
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
                      title={canGenerate ? 'Generate (⌘/Ctrl + Enter)' : 'Upload a video first'}
                      aria-label="Generate"
                    >
                      <ArrowUp className="h-7 w-7" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
