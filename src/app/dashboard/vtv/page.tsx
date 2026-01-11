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
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Film,
  Gauge,
  History,
  Home,
  Layers,
  Mic,
  Palette,
  Scissors,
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
  { id: 'vtv-remaster-v1', label: 'Remaster v1' },
  { id: 'vtv-remaster-v2', label: 'Remaster v2' },
]

type EnhancementPreset = {
  id: string
  label: string
  description: string
  highlights: string[]
}

type ColorGradeProfile = {
  id: string
  label: string
  description: string
  swatch: string
}

type OverlayEffect = {
  id: string
  label: string
  description: string
}

type GeneratedRender = {
  id: string
  presetId: string
  gradeId: string
  effects: string[]
  url: string
  poster: string
  createdAt: number
  status: 'processing' | 'ready'
  duration: number
  trimRange: [number, number]
}

const ENHANCEMENT_PRESETS: EnhancementPreset[] = [
  {
    id: 'stabilize-cine',
    label: 'Stabilize + Polish',
    description: 'Reframe, smooth camera shake, and lift exposure roll-off.',
    highlights: ['Auto horizon lock', 'Micro-jitter removal', 'Highlight recovery'],
  },
  {
    id: 'slowmo-depth',
    label: 'Depth Slow-Mo',
    description: 'Optical flow interpolation with depth-aware motion blur.',
    highlights: ['Frame blend v2', 'Depth mask isolation', 'Highlight bloom'],
  },
  {
    id: 'story-cut',
    label: 'Story Cut FX',
    description: 'Adds punch-in beats, light leaks, and rhythmic flashes.',
    highlights: ['Beat-synced zooms', 'Analog light leaks', 'Dynamic vignette'],
  },
]

const GRADE_PROFILES: ColorGradeProfile[] = [
  {
    id: 'neo-noir',
    label: 'Neo-Noir Twilight',
    description: 'Deep blues, chrome highlights, and cinematic contrast.',
    swatch: 'linear-gradient(135deg, #0f172a 0%, #172554 60%, #60a5fa 100%)',
  },
  {
    id: 'sun-kissed',
    label: 'Sun-Kissed Glow',
    description: 'Warm amber mids with teal shadow balance.',
    swatch: 'linear-gradient(135deg, #fbbf24 0%, #f97316 50%, #2563eb 100%)',
  },
  {
    id: 'studio-neutral',
    label: 'Studio Neutral',
    description: 'Balanced tone-mapping with skin-safe saturation.',
    swatch: 'linear-gradient(135deg, #d1d5db 0%, #9ca3af 50%, #4b5563 100%)',
  },
]

const OVERLAY_EFFECTS: OverlayEffect[] = [
  {
    id: 'light-ripples',
    label: 'Light Ripples',
    description: 'Soft volumetric streaks that follow subject motion.',
  },
  {
    id: 'particle-embers',
    label: 'Particle Embers',
    description: 'Dynamic glints and dust motes for atmospheric depth.',
  },
  {
    id: 'hud-glow',
    label: 'HUD Glow',
    description: 'Subtle UI glyphs and scanlines for sci-fi footage.',
  },
]

const SAMPLE_RENDER = 'https://storage.googleapis.com/coverr-main/mp4/Footboys.mp4'

export default function VideoToVideoPage() {
  const [assistInput, setAssistInput] = useState('')
  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [sourceUrl, setSourceUrl] = useState<string | null>(null)
  const [selectedPreset, setSelectedPreset] = useState<string>('stabilize-cine')
  const [selectedGrade, setSelectedGrade] = useState<string>('neo-noir')
  const [selectedEffects, setSelectedEffects] = useState<string[]>(['light-ripples'])
  const [stabilization, setStabilization] = useState<number>(0.7)
  const [noiseReduction, setNoiseReduction] = useState<number>(0.45)
  const [detailSharpen, setDetailSharpen] = useState<number>(0.55)
  const [trimRange, setTrimRange] = useState<[number, number]>([0, 12])
  const [renders, setRenders] = useState<GeneratedRender[]>([])
  const [selectedRenderId, setSelectedRenderId] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  const [activeNavTab, setActiveNavTab] = useState<NavTabKey>('home')
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true)

  const [chipReference, setChipReference] = useState<boolean>(false)
  const [chipEnhance, setChipEnhance] = useState<boolean>(false)
  const [composerRatioId, setComposerRatioId] = useState<string>(COMPOSER_RATIOS[0]?.id ?? '16:9')
  const [videoModelId, setVideoModelId] = useState<string>(VIDEO_MODELS[0]?.id ?? 'vtv-remaster-v1')

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sourceInputRef = useRef<HTMLInputElement | null>(null)

  const selectedRender = useMemo(
    () => renders.find((item) => item.id === selectedRenderId) ?? null,
    [renders, selectedRenderId]
  )

  const stats = useMemo(() => {
    const total = renders.length
    const ready = renders.filter((item) => item.status === 'ready').length
    const avgDuration = total > 0
      ? Math.round(
          renders.reduce((acc, cur) => acc + (cur.trimRange[1] - cur.trimRange[0]), 0) / total
        )
      : 0
    return { total, ready, avgDuration }
  }, [renders])

  const revokeSource = useCallback((url: string | null) => {
    if (url) URL.revokeObjectURL(url)
  }, [])

  useEffect(() => {
    return () => {
      revokeSource(sourceUrl)
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [sourceUrl, revokeSource])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem('vtv_right_sidebar_open')
      if (raw === '0') setRightSidebarOpen(false)
    } catch {}
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem('vtv_right_sidebar_open', rightSidebarOpen ? '1' : '0')
    } catch {}
  }, [rightSidebarOpen])

  const handleEffectsToggle = useCallback((effectId: string) => {
    setSelectedEffects((prev) =>
      prev.includes(effectId) ? prev.filter((id) => id !== effectId) : [...prev, effectId]
    )
  }, [])

  const processSource = useCallback(
    (file: File | null) => {
      if (!file) return false

      if (!file.type.startsWith('video/')) {
        setError('Upload an MP4, MOV, or WEBM video file.')
        return false
      }
      if (file.size > 150 * 1024 * 1024) {
        setError('Keep source videos under 150MB for rapid proxy generation.')
        return false
      }

      setError(null)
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

  const buildPoster = useCallback(() => {
    const seed = Math.floor(Math.random() * 10_000)
    return `https://picsum.photos/seed/vtv-${seed}/960/540`
  }, [])

  const handleGenerate = useCallback(() => {
    if (!sourceFile && !sourceUrl) {
      setError('Import a base video clip to stylize.')
      return
    }

    setError(null)
    setIsProcessing(true)

    const id = `${Date.now()}`
    const duration = Math.max(4, Math.round(trimRange[1] - trimRange[0]))

    const nextRender: GeneratedRender = {
      id,
      presetId: selectedPreset,
      gradeId: selectedGrade,
      effects: selectedEffects,
      url: SAMPLE_RENDER,
      poster: buildPoster(),
      createdAt: Date.now(),
      status: 'processing',
      duration,
      trimRange,
    }

    setRenders((prev) => [nextRender, ...prev])
    setSelectedRenderId(id)

    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      setRenders((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status: 'ready' } : item))
      )
      setIsProcessing(false)
    }, 1400)
  }, [buildPoster, selectedEffects, selectedGrade, selectedPreset, sourceFile, sourceUrl, trimRange])

  const clearSource = useCallback(() => {
    setSourceFile(null)
    setChipReference(false)
    revokeSource(sourceUrl)
    setSourceUrl(null)
    if (sourceInputRef.current) {
      sourceInputRef.current.value = ''
    }
  }, [revokeSource, sourceUrl])

  const handleDownload = useCallback((render: GeneratedRender) => {
    const link = document.createElement('a')
    link.href = render.url
    link.download = `vtv-render-${render.id}.mp4`
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }, [])

  const formatTime = useCallback((timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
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

  return (
    <div className="min-h-screen bg-[#f3f6ff] px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-8">
        <header className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-8 shadow-[0_24px_48px_rgba(45,107,255,0.1)]">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#e7edff] px-3 py-1 text-xs font-semibold text-[#2d6bff]">
                <Layers className="h-4 w-4" />
                Video to Video Studio
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-[#152055] sm:text-4xl">
                Elevate existing footage with adaptive stabilization and expressive color loops
              </h1>
              <p className="text-sm leading-relaxed text-[#525f94]">
                Upload a base clip, select enhancement recipes, and ClipNarrate will re-time, recolor, and stylize while
                preserving narrative motion cues. Chain presets to build cinematic remasters in minutes.
              </p>
              <div className="flex flex-wrap gap-3 text-sm text-[#4f5d8f]">
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Sparkles className="h-4 w-4 text-[#2d6bff]" /> AI stabilization + retiming
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Gauge className="h-4 w-4 text-[#2d6bff]" /> Precision color mapping
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Clock className="h-4 w-4 text-[#2d6bff]" /> {trimRange[1] - trimRange[0]}s proxy renders
                </span>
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
                    activeNavTab === 'history'
                      ? 'bg-white text-[#1c2554] shadow-sm'
                      : 'text-[#54619b] hover:bg-white/60'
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

            <div className="grid w-full max-w-sm gap-4 rounded-2xl border border-[#2d6bff]/15 bg-gradient-to-br from-white to-[#f5f8ff] p-5 text-sm text-[#1c2451]">
              <div className="flex items-center justify-between">
                <span>Processed clips</span>
                <span className="text-lg font-semibold text-[#2d6bff]">{stats.total}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Ready for review</span>
                <span className="text-lg font-semibold">{stats.ready}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Avg draft length</span>
                <span className="text-lg font-semibold">{stats.avgDuration || '—'} sec</span>
              </div>
              <p className="text-xs text-[#6572a0]">
                Renders export in 960×540 proxies. Upgrade to unlock 4K mezzanine delivery and alpha channel exports.
              </p>
            </div>
          </div>
        </header>

        {activeNavTab === 'home' ? (
        <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-6">
            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-[#152055]">Source clip & notes</h2>
                  <p className="text-sm text-[#59659b]">Drop footage, then specify trim and enhancement goals.</p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#c9d4ff] px-4 py-2 text-sm font-semibold text-[#1f2c61] transition hover:bg-[#edf1ff]">
                  <Upload className="h-4 w-4" /> Import video
                  <input ref={sourceInputRef} type="file" accept="video/*" onChange={handleUpload} className="hidden" />
                </label>
              </div>

              <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                <div className="space-y-4">
                  <div
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={handleDrop}
                    className={cn(
                      'flex min-h-[240px] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-[#bdc8ff] bg-[#f7f9ff] px-6 py-8 text-center text-sm text-[#4e5b8e] transition',
                      sourceUrl && 'border-solid border-[#2d6bff] bg-[#eef2ff]'
                    )}
                  >
                    {sourceUrl ? (
                      <div className="w-full space-y-4">
                        <video
                          src={sourceUrl}
                          controls
                          preload="metadata"
                          className="h-full w-full overflow-hidden rounded-xl border border-[#d7defc] bg-black"
                        />
                        <div className="flex flex-wrap justify-between gap-3 text-xs text-[#435082]">
                          <span className="rounded-full bg-white px-3 py-1 font-semibold text-[#1f2c61]">
                            {sourceFile?.name ?? 'Imported clip'}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="border-[#cdd4ff] text-[#1f2c61] hover:bg-[#eef2ff]"
                            onClick={() => {
                              setSourceFile(null)
                              revokeSource(sourceUrl)
                              setSourceUrl(null)
                            }}
                          >
                            Remove source
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#e8edff] text-[#2d6bff] shadow-inner">
                          <Video className="h-8 w-8" />
                        </div>
                        <div>
                          <p className="font-semibold text-[#1c2554]">Drop video file</p>
                          <p className="mt-1 text-xs text-[#5e6aa0]">MP4, MOV, WEBM • up to 150MB</p>
                        </div>
                        <span className="text-xs text-[#5a6696]">or click “Import video” above</span>
                      </>
                    )}
                  </div>

                  {error && <p className="text-sm font-semibold text-[#d8475f]">{error}</p>}

                  <div className="grid gap-5 rounded-2xl border border-[#dfe4ff] bg-[#f8faff] p-5">
                    <div className="flex items-center justify-between text-sm text-[#1b2753]">
                      <span>Trim selection</span>
                      <span className="text-xs text-[#5e6aa0]">{trimRange[0]}s – {trimRange[1]}s</span>
                    </div>
                    <Slider
                      min={0}
                      max={24}
                      step={1}
                      value={[trimRange[0], trimRange[1]]}
                      onValueChange={(value) => {
                        const start = Math.min(value[0] ?? trimRange[0], value[1] ?? trimRange[1])
                        const end = Math.max(value[0] ?? trimRange[0], value[1] ?? trimRange[1])
                        setTrimRange([start, end])
                      }}
                      className="[&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#2d6bff]"
                    />

                    <div className="grid gap-4 md:grid-cols-3">
                      <div>
                        <div className="flex items-center justify-between text-sm text-[#1b2753]">
                          <span>Stabilization</span>
                          <span className="text-xs text-[#5e6aa0]">{Math.round(stabilization * 100)}%</span>
                        </div>
                        <Slider
                          min={0}
                          max={1}
                          step={0.05}
                          value={[stabilization]}
                          onValueChange={(value) => setStabilization(value[0] ?? stabilization)}
                          className="mt-3 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#4a6bff]"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-sm text-[#1b2753]">
                          <span>Noise balance</span>
                          <span className="text-xs text-[#5e6aa0]">{Math.round(noiseReduction * 100)}%</span>
                        </div>
                        <Slider
                          min={0}
                          max={1}
                          step={0.05}
                          value={[noiseReduction]}
                          onValueChange={(value) => setNoiseReduction(value[0] ?? noiseReduction)}
                          className="mt-3 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#6f87ff]"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-sm text-[#1b2753]">
                          <span>Detail sharpen</span>
                          <span className="text-xs text-[#5e6aa0]">{Math.round(detailSharpen * 100)}%</span>
                        </div>
                        <Slider
                          min={0}
                          max={1}
                          step={0.05}
                          value={[detailSharpen]}
                          onValueChange={(value) => setDetailSharpen(value[0] ?? detailSharpen)}
                          className="mt-3 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#8fa0ff]"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-4 rounded-2xl border border-[#dfe4ff] bg-[#f8faff] p-5 text-sm text-[#1b2350]">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#6c78a0]">
                    <Scissors className="h-4 w-4" /> Workflow tips
                  </div>
                  <ul className="space-y-3 text-sm text-[#4c598d]">
                    <li>• Keep proxy trims under 18 seconds for real-time previews.</li>
                    <li>• Stabilization above 85% may crop edges—pair with Studio Neutral grade.</li>
                    <li>• Layer two overlay effects max to avoid motion clutter.</li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <div className="flex items-center gap-3 text-[#152055]">
                <Wand2 className="h-5 w-5 text-[#2d6bff]" />
                <h3 className="text-lg font-semibold">Enhancement recipes</h3>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-3">
                {ENHANCEMENT_PRESETS.map((preset) => {
                  const active = preset.id === selectedPreset
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedPreset(preset.id)}
                      className={cn(
                        'h-full rounded-2xl border px-4 py-4 text-left text-sm transition',
                        active
                          ? 'border-[#2d6bff] bg-[#eef3ff] text-[#17244f] shadow-[0_14px_28px_rgba(45,107,255,0.14)]'
                          : 'border-[#e1e6ff] bg-[#f8faff] text-[#56639c] hover:border-[#cdd4ff] hover:bg-white'
                      )}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.22em] text-[#6c78a0]">
                        <span>{preset.label}</span>
                        {active && <Check className="h-3.5 w-3.5 text-[#2d6bff]" />}
                      </div>
                      <p className="mt-3 text-xs leading-relaxed text-[#495587]">{preset.description}</p>
                      <ul className="mt-3 space-y-1 text-xs text-[#5a6696]">
                        {preset.highlights.map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    </button>
                  )
                })}
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-3">
                {GRADE_PROFILES.map((profile) => {
                  const active = profile.id === selectedGrade
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => setSelectedGrade(profile.id)}
                      className={cn(
                        'rounded-2xl border px-4 py-4 text-left text-sm transition',
                        active
                          ? 'border-[#2d6bff] bg-[#ecf1ff] text-[#17244f] shadow-[0_14px_24px_rgba(45,107,255,0.14)]'
                          : 'border-[#e1e6ff] bg-[#f8faff] text-[#56639c] hover:border-[#cdd4ff] hover:bg-white'
                      )}
                    >
                      <span
                        className="block h-10 rounded-xl"
                        style={{ background: profile.swatch }}
                      />
                      <p className="mt-3 text-sm font-semibold text-[#17244f]">{profile.label}</p>
                      <p className="mt-2 text-xs leading-relaxed text-[#495587]">{profile.description}</p>
                    </button>
                  )
                })}
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-3">
                {OVERLAY_EFFECTS.map((effect) => {
                  const active = selectedEffects.includes(effect.id)
                  return (
                    <button
                      key={effect.id}
                      type="button"
                      onClick={() => handleEffectsToggle(effect.id)}
                      className={cn(
                        'rounded-2xl border px-4 py-4 text-left text-sm transition',
                        active
                          ? 'border-[#2d6bff] bg-[#f1f4ff] text-[#17244f] shadow-[0_12px_22px_rgba(45,107,255,0.12)]'
                          : 'border-[#e3e8ff] bg-[#f8faff] text-[#56639c] hover:border-[#cdd4ff] hover:bg-white'
                      )}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.22em] text-[#6c78a0]">
                        {effect.label}
                        {active && <Check className="h-3.5 w-3.5 text-[#2d6bff]" />}
                      </div>
                      <p className="mt-3 text-xs leading-relaxed text-[#495587]">{effect.description}</p>
                    </button>
                  )
                })}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <Button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isProcessing}
                  className="inline-flex items-center gap-2 rounded-full bg-[#2d6bff] px-6 py-2 text-sm font-semibold text-white shadow-[0_18px_36px_rgba(45,107,255,0.28)] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isProcessing ? 'Rendering enhancement…' : 'Generate enhanced draft'}
                </Button>
                <p className="text-xs text-[#5a6696]">
                  Renders queue one at a time. You can stack presets after the first pass finalizes.
                </p>
              </div>
            </div>

            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <div className="flex items-center justify-between text-sm text-[#17244f]">
                <h3 className="text-lg font-semibold">Enhancement queue</h3>
                <span className="text-xs text-[#5d6796]">Newest first</span>
              </div>

              {renders.length === 0 ? (
                <div className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-dashed border-[#cdd6ff] bg-[#f8faff] px-6 py-10 text-center text-sm text-[#59659b]">
                  <Sparkles className="h-6 w-6 text-[#2d6bff]" />
                  No renders yet. Upload a source clip and generate your first enhancement.
                </div>
              ) : (
                <div className="mt-6 grid gap-4">
                  {renders.map((render) => {
                    const active = render.id === selectedRenderId
                    const presetMeta = ENHANCEMENT_PRESETS.find((preset) => preset.id === render.presetId)
                    const gradeMeta = GRADE_PROFILES.find((grade) => grade.id === render.gradeId)

                    return (
                      <div
                        key={render.id}
                        className={cn(
                          'grid gap-4 rounded-2xl border px-4 py-4 transition md:grid-cols-[220px_minmax(0,1fr)]',
                          active
                            ? 'border-[#2d6bff] bg-[#f1f4ff] shadow-[0_18px_32px_rgba(45,107,255,0.18)]'
                            : 'border-[#e1e6ff] bg-white hover:border-[#cdd6ff]'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedRenderId(render.id)}
                          className="group relative overflow-hidden rounded-xl"
                        >
                          <img
                            src={render.poster}
                            alt="Enhanced frame preview"
                            className="h-full w-full object-cover transition group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent" />
                          <div className="absolute bottom-3 left-3 flex items-center gap-2 text-xs font-semibold text-white">
                            <Video className="h-4 w-4" /> {render.duration}s
                          </div>
                          <div className="absolute top-3 right-3 rounded-full bg-white/85 px-3 py-1 text-[11px] font-semibold text-[#1d2d68]">
                            {render.status === 'ready' ? 'Ready' : 'Rendering'}
                          </div>
                        </button>

                        <div className="flex flex-col justify-between gap-4">
                          <div className="space-y-3 text-sm text-[#1c2554]">
                            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.22em] text-[#6c78a0]">
                              <span>{presetMeta?.label ?? 'Preset'}</span>
                              <span>•</span>
                              <span>{gradeMeta?.label ?? 'Grade profile'}</span>
                              <span>•</span>
                              <span>{formatTime(render.createdAt)}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5e6aa0]">
                              {render.effects.map((effectId) => (
                                <span key={effectId} className="rounded-full bg-[#eef2ff] px-3 py-1 font-semibold text-[#1d2d68]">
                                  {OVERLAY_EFFECTS.find((effect) => effect.id === effectId)?.label ?? effectId}
                                </span>
                              ))}
                              <span>Trim: {render.trimRange[0]}s – {render.trimRange[1]}s</span>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-3">
                            <Button
                              type="button"
                              variant="outline"
                              className="border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]"
                              onClick={() => handleDownload(render)}
                            >
                              <Download className="mr-2 h-4 w-4" />
                              Download draft
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              className="text-[#2d6bff] hover:bg-[#eef2ff]"
                              onClick={() => setSelectedRenderId(render.id)}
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
          </div>

          <aside className="space-y-6">
            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-5 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <h3 className="text-lg font-semibold text-[#152055]">Live preview</h3>
              <p className="mt-2 text-sm text-[#5a6696]">Review enhancement passes and compare grade combinations.</p>

              {selectedRender ? (
                <div className="mt-5 space-y-4">
                  <video
                    key={selectedRender.id}
                    src={selectedRender.url}
                    poster={selectedRender.poster}
                    controls
                    preload="metadata"
                    className="aspect-video w-full overflow-hidden rounded-2xl border border-[#d7defc] bg-black"
                  />
                  <div className="rounded-2xl bg-[#f4f6ff] px-4 py-4 text-sm text-[#1d2750]">
                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.22em] text-[#66729d]">
                      Enhancement synopsis
                      <span>{selectedRender.duration}s draft</span>
                    </div>
                    <p className="mt-3 text-xs text-[#4f5d8f]">
                      {ENHANCEMENT_PRESETS.find((preset) => preset.id === selectedRender.presetId)?.description}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-[#5f6da3]">
                      <span className="rounded-full bg-white px-3 py-1 font-semibold text-[#1d2d68]">
                        {GRADE_PROFILES.find((profile) => profile.id === selectedRender.gradeId)?.label ?? 'Grade'}
                      </span>
                      <span>Effects: {selectedRender.effects.length || 'None'}</span>
                      <span>Trim: {selectedRender.trimRange[0]}s – {selectedRender.trimRange[1]}s</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border border-dashed border-[#cdd6ff] bg-[#f8faff] px-4 py-10 text-center text-sm text-[#5f6da3]">
                  Select an enhanced clip to preview it here.
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-5 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <h3 className="text-lg font-semibold text-[#152055]">Finishing checklist</h3>
              <ul className="mt-4 space-y-3 text-sm text-[#516097]">
                <li className="rounded-2xl bg-[#f6f8ff] px-4 py-3">• Export mezzanine renders as ProRes HQ for grading suites.</li>
                <li className="rounded-2xl bg-[#f6f8ff] px-4 py-3">• Keep stabilization below 0.9 when footage has intentional handheld energy.</li>
                <li className="rounded-2xl bg-[#f6f8ff] px-4 py-3">• Stack Grade + Overlay passes to version for alternate moods.</li>
              </ul>
            </div>
          </aside>
        </section>
        ) : (
          <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-10 shadow-[0_18px_36px_rgba(17,24,39,0.08)]">
            <div className="mx-auto max-w-lg text-center">
              <div className="text-sm font-semibold text-[#2d6bff]">{activeNavTab === 'history' ? 'History' : 'Public'}</div>
              <h2 className="mt-2 text-2xl font-semibold text-[#131e47]">Nothing here yet</h2>
              <p className="mt-2 text-sm text-[#5a6696]">Generate a remaster from the Home tab to populate this feed.</p>
            </div>
          </div>
        )}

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
                      disabled={isProcessing || !canGenerate}
                      className={cn(
                        'flex h-11 w-11 items-center justify-center rounded-full text-base font-semibold text-white shadow-[0_14px_32px_rgba(74,108,255,0.32)] transition',
                        canGenerate ? 'bg-[#4a6cff] hover:bg-[#2f3fa0]' : 'bg-[#aeb9e3] cursor-not-allowed'
                      )}
                      title={canGenerate ? 'Generate (⌘/Ctrl + Enter)' : 'Upload a video first'}
                      aria-label="Generate"
                    >
                      {isProcessing ? <Clock className="h-5 w-5" /> : <ArrowUp className="h-7 w-7" />}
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
