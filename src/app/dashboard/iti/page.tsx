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
  BadgeInfo,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileImage,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Mic,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
  LayoutGrid,
  Users,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Slider } from '@/components/ui/slider'
import { cn } from '@/lib/utils'

type NavTabKey = 'home' | 'history' | 'public'

const NAV_TABS: { id: NavTabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: LayoutGrid },
  { id: 'history', label: 'History', icon: History },
  { id: 'public', label: 'Public', icon: Users },
]

const ASPECT_RATIOS = [
  { id: '1:1', label: 'Square', usage: 'Thumbnails, profile shots', orientation: 'square' as const },
  { id: '16:9', label: 'Widescreen', usage: 'YouTube, cinematic, banners', orientation: 'landscape' as const },
  { id: '3:2', label: 'Photography', usage: 'Print-friendly compositions', orientation: 'landscape' as const },
  { id: '4:5', label: 'Portrait', usage: 'Instagram, editorial', orientation: 'portrait' as const },
  { id: '9:16', label: 'Vertical video', usage: 'TikTok, Shorts, Stories', orientation: 'portrait' as const },
]

const ASPECT_LOOKUP = ASPECT_RATIOS.reduce<Record<string, (typeof ASPECT_RATIOS)[number]>>((acc, ratio) => {
  acc[ratio.id] = ratio
  return acc
}, {} as Record<string, (typeof ASPECT_RATIOS)[number]>)

type ComposerProvider = {
  id: string
  name: string
  logo?: string
}

type ComposerModel = {
  id: string
  label: string
  description?: string
}

const MODEL_OPTIONS: { provider: ComposerProvider; model: ComposerModel }[] = [
  {
    provider: { id: 'stability', name: 'Stability' },
    model: { id: 'sdxl', label: 'SDXL', description: 'High-quality general generation' },
  },
  {
    provider: { id: 'bytez', name: 'Bytez' },
    model: { id: 'bytez-v1', label: 'Bytez V1', description: 'Fast iteration model' },
  },
]

const ITI_STYLE_PREVIEW_LOOKUP: Record<string, string> = {
  'concept-art': '/styles/real.png',
  'studio-photo': '/styles/chibi.png',
  'graphic-novel': '/styles/anime.webp',
  'analog-film': '/styles/ghibli.png',
}

const STYLE_PRESETS = [
  {
    id: 'concept-art',
    label: 'Concept Art',
    description: 'Painterly strokes, atmospheric depth, bold silhouettes.',
    gradient: 'linear-gradient(135deg, #4361ee 0%, #3a0ca3 100%)',
  },
  {
    id: 'studio-photo',
    label: 'Studio Photo',
    description: 'Photoreal finishes with controlled lighting and detail.',
    gradient: 'linear-gradient(135deg, #ff5f6d 0%, #ffc371 100%)',
  },
  {
    id: 'graphic-novel',
    label: 'Graphic Novel',
    description: 'High-contrast line art with halftone texture accents.',
    gradient: 'linear-gradient(135deg, #0cebeb 0%, #20e3b2 50%, #29ffc6 100%)',
  },
  {
    id: 'analog-film',
    label: 'Analog Film',
    description: 'Soft grain, vintage palettes, subtle bloom highlights.',
    gradient: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
  },
]

const STRENGTH_PRESETS = [0.2, 0.35, 0.5, 0.65, 0.8]
const GUIDANCE_PRESETS = [5, 7, 9, 11]
const STEP_PRESETS = [20, 30, 40]

const SAMPLE_PROMPTS = [
  'Transform into a cyberpunk city street at dusk, glowing signage, reflective puddles, cinematic contrast',
  'Reimagine as an Art Nouveau poster with flowing lines, floral motifs, and warm gold accents',
  'Convert into a dreamy watercolor landscape with soft edges and pastel light leaks',
  'Turn this portrait into an 80s sci-fi magazine cover, chrome typography, neon rim light',
]

type GenerationRecord = {
  id: string
  url: string
  prompt: string
  styleId: string
  aspectRatioId: string
  createdAt: number
  strength: number
  guidance: number
  steps: number
  seed: number
  preserveColor: boolean
}

export default function ImageToImagePage() {
  const [prompt, setPrompt] = useState('Evolve this shot into a high-energy concept render with volumetric light shafts, saturated cinematic colors, dynamic brushwork, and subtle grain')
  const [negativePrompt, setNegativePrompt] = useState('low detail, washed out color, duplicate subjects, warped perspective, distortion, text overlay')
  const [selectedStyle, setSelectedStyle] = useState<string>('concept-art')
  const [strength, setStrength] = useState<number>(0.5)
  const [guidance, setGuidance] = useState<number>(7)
  const [steps, setSteps] = useState<number>(30)
  const [seed, setSeed] = useState<number>(() => Math.round(Math.random() * 10_000))
  const [preserveColor, setPreserveColor] = useState(true)

  const [aspectRatio, setAspectRatio] = useState<string>('16:9')
  const [providerId, setProviderId] = useState<string>(MODEL_OPTIONS[0]?.provider.id ?? 'stability')
  const [modelId, setModelId] = useState<string>(MODEL_OPTIONS[0]?.model.id ?? 'sdxl')

  const [baseImageFile, setBaseImageFile] = useState<File | null>(null)
  const [baseImageUrl, setBaseImageUrl] = useState<string | null>(null)
  const [maskFile, setMaskFile] = useState<File | null>(null)
  const [maskUrl, setMaskUrl] = useState<string | null>(null)

  const [generations, setGenerations] = useState<GenerationRecord[]>([])
  const [selectedGenerationId, setSelectedGenerationId] = useState<string | null>(null)

  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const [activeNavTab, setActiveNavTab] = useState<NavTabKey>('home')
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true)

  const [styleSidebarTab, setStyleSidebarTab] = useState<'templates' | 'favorites'>('templates')

  const [assistInput, setAssistInput] = useState('')

  const [chipReference, setChipReference] = useState(false)
  const [chipEnhance, setChipEnhance] = useState(true)
  const [referenceFile, setReferenceFile] = useState<File | null>(null)
  const [referencePreviewUrl, setReferencePreviewUrl] = useState<string | null>(null)
  const referenceInputRef = useRef<HTMLInputElement | null>(null)

  const baseImageInputRef = useRef<HTMLInputElement | null>(null)

  const galleryRef = useRef<HTMLDivElement | null>(null)

  const clearReference = useCallback(() => {
    setChipReference(false)
    setReferenceFile(null)
    if (referencePreviewUrl) URL.revokeObjectURL(referencePreviewUrl)
    setReferencePreviewUrl(null)
  }, [referencePreviewUrl])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem('iti_right_sidebar_open')
      if (raw === '0') setRightSidebarOpen(false)
    } catch {}
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem('iti_right_sidebar_open', rightSidebarOpen ? '1' : '0')
    } catch {}
  }, [rightSidebarOpen])

  const selectedGeneration = useMemo(
    () => generations.find((item) => item.id === selectedGenerationId) ?? null,
    [generations, selectedGenerationId]
  )

  const stats = useMemo(() => {
    const total = generations.length
    const remixes = generations.filter((item) => item.strength >= 0.6).length
    const uniquePrompts = new Set(generations.map((item) => item.prompt)).size
    return { total, remixes, uniquePrompts }
  }, [generations])

  const revokeUrl = useCallback((url: string | null) => {
    if (url) URL.revokeObjectURL(url)
  }, [])

  const handleBaseImage = useCallback(
    (file: File | null) => {
      if (!file) {
        setBaseImageFile(null)
        revokeUrl(baseImageUrl)
        setBaseImageUrl(null)
        return
      }

      if (!file.type.startsWith('image/')) {
        setError('Upload a valid base image (PNG, JPG, or WEBP).')
        return
      }

      if (file.size > 25 * 1024 * 1024) {
        setError('Base image too large. Keep under 25MB.')
        return
      }

      setError(null)
      setBaseImageFile(file)
      revokeUrl(baseImageUrl)
      setBaseImageUrl(URL.createObjectURL(file))
    },
    [baseImageUrl, revokeUrl]
  )

  const handleMaskImage = useCallback(
    (file: File | null) => {
      if (!file) {
        setMaskFile(null)
        revokeUrl(maskUrl)
        setMaskUrl(null)
        return
      }

      if (!file.type.startsWith('image/')) {
        setError('Mask must be a PNG, JPG, or WEBP.')
        return
      }

      if (file.size > 10 * 1024 * 1024) {
        setError('Mask too large. Keep under 10MB.')
        return
      }

      setError(null)
      setMaskFile(file)
      revokeUrl(maskUrl)
      setMaskUrl(URL.createObjectURL(file))
    },
    [maskUrl, revokeUrl]
  )

  const onBaseDrop: React.DragEventHandler<HTMLDivElement> = useCallback(
    (event) => {
      event.preventDefault()
      const file = event.dataTransfer.files?.[0] ?? null
      handleBaseImage(file)
    },
    [handleBaseImage]
  )

  const onMaskDrop: React.DragEventHandler<HTMLDivElement> = useCallback(
    (event) => {
      event.preventDefault()
      const file = event.dataTransfer.files?.[0] ?? null
      handleMaskImage(file)
    },
    [handleMaskImage]
  )

  const randomizeSeed = useCallback(() => {
    setSeed(Math.round(Math.random() * 10_000))
  }, [])

  const copyPrompt = useCallback(async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 1400)
    } catch (err) {
      console.error('[ITI] clipboard write failed', err)
    }
  }, [])

  const shareImage = useCallback((url: string) => {
    if (navigator.share) {
      navigator.share({ title: 'Generated Image', url }).catch(() => {})
    } else {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  }, [])

  const downloadImage = useCallback((url: string, name: string) => {
    const link = document.createElement('a')
    link.href = url
    link.download = name
    document.body.appendChild(link)
    link.click()
    link.remove()
  }, [])

  const generatePlaceholder = useCallback(() => {
    if (!baseImageUrl) return
    const timestamp = Date.now()
    const id = `${timestamp}-placeholder`
    const fallbackUrl = `${baseImageUrl}#remix-${seed}`
    const record: GenerationRecord = {
      id,
      url: fallbackUrl,
      prompt,
      styleId: selectedStyle,
      aspectRatioId: aspectRatio,
      createdAt: timestamp,
      strength,
      guidance,
      steps,
      seed,
      preserveColor,
    }
    setGenerations((prev) => [record, ...prev])
    setSelectedGenerationId(id)
  }, [aspectRatio, baseImageUrl, guidance, preserveColor, prompt, seed, selectedStyle, strength, steps])

  const generateImages = useCallback(async () => {
    if (!baseImageFile) {
      setError('Upload a base image before generating variations.')
      return
    }
    const effectivePrompt = (assistInput.trim() ? assistInput : prompt).trim()
    if (!effectivePrompt) {
      setError('Describe how you want the image to transform.')
      return
    }

    try {
      setIsGenerating(true)
      setError(null)

      const form = new FormData()
      form.append('prompt', effectivePrompt)
      form.append('negativePrompt', negativePrompt)
      form.append('style', selectedStyle)
      form.append('strength', String(strength))
      form.append('guidance', String(guidance))
      form.append('steps', String(steps))
      form.append('seed', String(seed))
      form.append('preserveColor', String(preserveColor))
      form.append('image', baseImageFile)
      if (maskFile) form.append('mask', maskFile)

      const response = await fetch('/api/iti', {
        method: 'POST',
        body: form,
      })

      if (!response.ok) {
        throw new Error(await response.text())
      }

      const payload = (await response.json()) as {
        success?: boolean
        images?: { url: string; seed?: number }[]
        message?: string
      }

      if (!payload?.success || !payload.images?.length) {
        throw new Error(payload?.message || 'No images returned from generator.')
      }

      const timestamp = Date.now()
      const mapped = payload.images.map((item, index) => ({
        id: `${timestamp}-${index}`,
        url: item.url,
        prompt: effectivePrompt,
        styleId: selectedStyle,
        aspectRatioId: aspectRatio,
        createdAt: timestamp,
        strength,
        guidance,
        steps,
        seed: item.seed ?? seed + index,
        preserveColor,
      }))

      setGenerations((prev) => [...mapped, ...prev])
      setSelectedGenerationId(mapped[0]?.id ?? null)

      if (assistInput.trim()) {
        setPrompt(effectivePrompt)
        setAssistInput('')
      }
    } catch (err) {
      console.error('[ITI] Generation error:', err)
      setError(err instanceof Error ? err.message : 'Failed to generate. Using placeholder remix preview.')
      generatePlaceholder()
    } finally {
      setIsGenerating(false)
    }
  }, [assistInput, aspectRatio, baseImageFile, generatePlaceholder, guidance, maskFile, negativePrompt, preserveColor, prompt, seed, selectedStyle, strength, steps])

  const renderStyleLibrary = () => (
    <section className="rounded-2xl border border-[#e4e8ff] bg-white px-6 py-6 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Style Library</p>
          <h3 className="text-lg font-semibold text-[#1c2451]">Image DNA</h3>
        </div>
        <div className="inline-flex rounded-full border border-[#dde4ff] bg-white/80 p-0.5 shadow-sm">
          <button
            type="button"
            onClick={() => setStyleSidebarTab('templates')}
            className={cn(
              'rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.28em] transition',
              styleSidebarTab === 'templates'
                ? 'bg-[#4a6cff] text-white shadow-[0_6px_14px_rgba(74,108,255,0.28)]'
                : 'text-[#6f7ba6] hover:bg-[#f2f4ff]'
            )}
          >
            Templates
          </button>
          <button
            type="button"
            onClick={() => setStyleSidebarTab('favorites')}
            className={cn(
              'rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.28em] transition',
              styleSidebarTab === 'favorites'
                ? 'bg-[#4a6cff] text-white shadow-[0_6px_14px_rgba(74,108,255,0.28)]'
                : 'text-[#6f7ba6] hover:bg-[#f2f4ff]'
            )}
          >
            Favorites
          </button>
        </div>
      </div>

      <div className="mt-5 space-y-5">
        {styleSidebarTab === 'templates' ? (
          <div className="grid grid-cols-2 gap-3">
            {STYLE_PRESETS.map((style) => {
              const isActive = selectedStyle === style.id
              const previewUrl = ITI_STYLE_PREVIEW_LOOKUP[style.id]
              return (
                <div
                  key={style.id}
                  className={cn(
                    'group relative aspect-[3/2] overflow-hidden rounded-[20px] text-left transition',
                    isActive
                      ? 'ring-2 ring-[#4a6cff] shadow-[0_16px_32px_rgba(74,108,255,0.22)]'
                      : 'hover:ring-2 hover:ring-[#c3cffc] hover:shadow-lg'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedStyle(style.id)}
                    className="absolute inset-0 z-10 h-full w-full"
                    aria-label={`Select ${style.id} style`}
                  />
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={style.label}
                      className="absolute inset-0 h-full w-full rounded-[20px] object-cover transition duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <span className="absolute inset-0" style={{ backgroundImage: style.gradient }} />
                  )}
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center rounded-b-[20px] bg-gradient-to-t from-[#040821]/85 via-[#040821]/35 to-transparent px-3 py-2">
                    <span className="text-[12px] font-bold uppercase tracking-[0.28em] text-white line-clamp-2">{style.id}</span>
                  </span>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#dfe5ff] bg-[#f8f9ff] px-4 py-6 text-center text-[11px] text-[#8b96c1]">
            No favorite styles yet.
          </div>
        )}
      </div>
    </section>
  )

  useEffect(() => {
    return () => {
      revokeUrl(baseImageUrl)
      revokeUrl(maskUrl)
      if (referencePreviewUrl) URL.revokeObjectURL(referencePreviewUrl)
    }
  }, [baseImageUrl, maskUrl, referencePreviewUrl, revokeUrl])

  useEffect(() => {
    if (!generations.length) return
    const timeout = setTimeout(() => {
      galleryRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
    }, 160)
    return () => clearTimeout(timeout)
  }, [generations])

  return (
    <div className="relative flex min-h-screen flex-col bg-[#f7f8ff] text-[#1c2451]">
      <div className="flex w-full justify-center border-b border-[#dbe3ff] bg-white/70 px-6 py-6 backdrop-blur">
        <nav className="inline-flex items-center rounded-full border border-[#cfd6ff] bg-white/95 p-1 shadow-sm">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeNavTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveNavTab(tab.id)}
                className={cn(
                  'group inline-flex items-center gap-2 rounded-full px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.26em] transition',
                  isActive
                    ? 'bg-[#4a6cff] text-white shadow-[0_10px_24px_rgba(74,108,255,0.26)]'
                    : 'text-[#4a58b3] hover:bg-[#eff2ff] hover:text-[#1f2975]'
                )}
                aria-pressed={isActive}
              >
                <Icon className={cn('h-3.5 w-3.5', isActive ? 'text-white' : 'text-[#7c86c7] group-hover:text-[#4a6cff]')} />
                {tab.label}
              </button>
            )
          })}
        </nav>
      </div>

      <div className="flex flex-1 min-h-0">
        <div className="flex-1 overflow-y-auto">
          <main className="mx-auto w-full max-w-6xl px-6 pb-32 pt-10 sm:px-10 lg:px-12 xl:px-16">
            {activeNavTab === 'home' ? (
              <>
                <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Visual Lab</p>
                    <h1 className="mt-3 text-3xl font-semibold text-[#1c2451]">Image to Image Remix</h1>
                    <p className="mt-3 max-w-2xl text-sm text-[#64709a]">
                      Upload a base frame, sketch, or render and evolve it with diffusion-powered style transfer. Blend prompt guidance, strength, and optional masks to control how far the transformation travels.
                    </p>
                  </div>
                  <div className="flex items-center gap-8 text-xs uppercase tracking-[0.32em] text-[#7b84ad]">
                    <div>
                      <span className="block text-[0.62rem] text-[#a4aed6]">Renders</span>
                      <span className="mt-1 block text-xl font-semibold text-[#1c2451]">{stats.total}</span>
                    </div>
                    <div>
                      <span className="block text-[0.62rem] text-[#a4aed6]">Unique Prompts</span>
                      <span className="mt-1 block text-xl font-semibold text-[#1c2451]">{stats.uniquePrompts}</span>
                    </div>
                  </div>
                </header>

                <input
                  ref={baseImageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(event) => handleBaseImage(event.target.files?.[0] ?? null)}
                />

                <div className="mt-10 flex justify-center">
                  <div className="w-full max-w-2xl space-y-6">
                    <section className="rounded-2xl border border-[#e4e8ff] bg-white px-6 py-6 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                      <header className="mb-4 flex items-center justify-between">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Base frame</p>
                          <h2 className="text-lg font-semibold text-[#1c2451]">Upload image</h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => baseImageInputRef.current?.click()}
                          className="inline-flex items-center gap-2 rounded-full border border-[#dfe5ff] bg-[#f8f9ff] px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                        >
                          <Upload className="h-4 w-4" /> Browse
                        </button>
                      </header>

                      {baseImageUrl ? (
                        <div className="overflow-hidden rounded-2xl border border-[#dfe5ff] bg-[#f8f9ff] p-3 shadow-inner">
                          <img
                            src={baseImageUrl}
                            alt="Base upload preview"
                            className="block w-full h-auto rounded-xl border border-[#d9e2ff] bg-white"
                          />
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#dfe5ff] bg-[#f8f9ff] px-6 py-12 text-center text-sm text-[#8b96c1]">
                          <Upload className="mb-3 h-8 w-8 text-[#4a6cff]" />
                          Upload a base image to start remixing.
                        </div>
                      )}

                      {baseImageFile ? (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                          <span className="text-[10px] uppercase tracking-[0.28em] text-[#9aa4d0]">{baseImageFile.name}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="px-3 py-1.5 text-xs font-semibold text-[#4a6cff] hover:bg-[#edf0ff]"
                            onClick={() => handleBaseImage(null)}
                          >
                            <X className="mr-2 h-3.5 w-3.5" /> Remove
                          </Button>
                        </div>
                      ) : null}
                    </section>
                  </div>
                </div>
                </>
            ) : null}

            {activeNavTab === 'history' ? (
              <section className="rounded-2xl border border-[#e4e8ff] bg-white px-6 py-6 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                <header className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Library</p>
                    <h2 className="text-xl font-semibold text-[#1c2451]">Your recent generations</h2>
                  </div>
                  <span className="text-[10px] uppercase tracking-[0.28em] text-[#9aa4d0]">{generations.length} items</span>
                </header>
                <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {generations.length ? (
                    generations.map((item) => (
                      <div key={item.id} className="flex flex-col gap-3 rounded-2xl border border-[#dfe5ff] bg-[#f8f9ff] p-3 shadow-sm">
                        <img src={item.url} alt={item.prompt} className="h-48 w-full rounded-xl border border-[#d9e2ff] object-cover" />
                        <div className="space-y-1 text-sm text-[#39426d]">
                          <p className="font-semibold">Seed {item.seed}</p>
                          <p className="text-xs leading-relaxed text-[#5b6694] line-clamp-3">{item.prompt}</p>
                          <p className="text-[10px] uppercase tracking-[0.26em] text-[#9aa4d0]">Aspect {item.aspectRatioId}</p>
                        </div>
                        <div className="flex items-center gap-2 pt-2 text-xs">
                          <Button variant="ghost" size="sm" className="px-3 py-1.5 text-[#4a6cff]" onClick={() => downloadImage(item.url, `${item.id}.png`)}>
                            <Download className="mr-2 h-3.5 w-3.5" /> Download
                          </Button>
                          <Button variant="ghost" size="sm" className="px-3 py-1.5 text-[#4a6cff]" onClick={() => shareImage(item.url)}>
                            <Share2 className="mr-2 h-3.5 w-3.5" /> Share
                          </Button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-full flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#dfe5ff] bg-[#f8f9ff] px-6 py-10 text-center text-sm text-[#8b96c1]">
                      <ImageIcon className="mb-3 h-8 w-8 text-[#4a6cff]" />
                      No generations yet. Create something magical in the Home tab.
                    </div>
                  )}
                </div>
              </section>
            ) : null}

            {activeNavTab === 'public' ? (
              <div className="space-y-6">
                <header className="max-w-3xl">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-[#8393d6]">Community Feed</p>
                  <h2 className="mt-2 text-3xl font-semibold text-[#1c2451]">Public showcase</h2>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[0.68rem] uppercase tracking-[0.28em] text-[#9aa4d0]">
                    <span>{generations.length} items</span>
                    <span className="hidden text-[#d0d6f8] sm:block">•</span>
                    <span className="text-[0.7rem] normal-case tracking-normal text-[#5b6694]">Images keep their native aspect ratios so you can review compositions exactly as rendered.</span>
                  </div>
                </header>

                {generations.length ? (
                  <div className="columns-1 gap-5 sm:columns-2 xl:columns-3">
                    {generations.map((item) => (
                      <article key={item.id} className="mb-5 break-inside-avoid">
                        <img src={item.url} alt={item.prompt} className="block w-full h-auto rounded-[22px]" loading="lazy" />
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-[26px] border border-dashed border-[#d8dfff] bg-gradient-to-br from-white via-[#f5f7ff] to-white px-8 py-16 text-center text-sm text-[#7e88b4]">
                    <Users className="mb-4 h-10 w-10 text-[#4a6cff]" />
                    <p className="max-w-sm text-[13px] leading-relaxed">No public entries yet. Generate imagery to populate the showcase.</p>
                  </div>
                )}
              </div>
            ) : null}
          </main>
        </div>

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
                  <h2 className="text-sm font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Style library</h2>
                ) : null}
                <button
                  type="button"
                  onClick={() => setRightSidebarOpen((v) => !v)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#dfe5ff] text-[#4a5bb9] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                  aria-label={rightSidebarOpen ? 'Collapse style library panel' : 'Expand style library panel'}
                >
                  {rightSidebarOpen ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                </button>
              </div>

              {rightSidebarOpen ? (
                <div className="flex-1 overflow-y-auto px-6 pb-32">
                  <div className="mt-6 space-y-6">{renderStyleLibrary()}</div>
                </div>
              ) : null}
            </div>
          </aside>
        ) : null}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-5 pointer-events-none">
        <div className="pointer-events-auto ml-10 w-full max-w-4xl space-y-3">
          {referencePreviewUrl ? (
            <div className="inline-flex max-w-xs items-center gap-2 rounded-full border border-[#dfe5ff] bg-white/95 px-2.5 py-1.5 text-[10px] text-[#1c2451] shadow-sm">
              <div className="relative h-7 w-7 overflow-hidden rounded-lg border border-[#dfe5ff] bg-[#f5f7ff]">
                <img src={referencePreviewUrl} alt="Reference preview" className="h-full w-full object-cover" />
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
                    void generateImages()
                  }
                }}
              />

              <input
                ref={referenceInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null
                  if (!file) return
                  setReferenceFile(file)
                  setChipReference(true)
                  if (referencePreviewUrl) URL.revokeObjectURL(referencePreviewUrl)
                  setReferencePreviewUrl(URL.createObjectURL(file))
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
                          ASPECT_LOOKUP[aspectRatio]?.orientation === 'landscape'
                            ? 'h-4 w-6'
                            : ASPECT_LOOKUP[aspectRatio]?.orientation === 'portrait'
                              ? 'h-6 w-4'
                              : 'h-5 w-5'
                        )}
                      />
                      <span className="flex flex-col leading-tight">
                        <span className="text-[12px] font-semibold text-[#1c2451]">{ASPECT_LOOKUP[aspectRatio]?.id ?? aspectRatio}</span>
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
                    {ASPECT_RATIOS.map((ratio) => (
                      <DropdownMenuItem
                        key={ratio.id}
                        onSelect={() => setAspectRatio(ratio.id)}
                        className={cn(
                          'group flex items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[11px] outline-none transition',
                          ratio.id === aspectRatio ? 'bg-[#edf1ff] text-[#1c2451]' : 'hover:bg-[#f4f6ff] hover:text-[#1c2451]'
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
                          <span className="text-[10px] text-[#8c96bd]">{ratio.usage}</span>
                        </div>
                        {ratio.id === aspectRatio ? (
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
                          {MODEL_OPTIONS.find((entry) => entry.provider.id === providerId && entry.model.id === modelId)?.model.label ?? 'Select model'}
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
                    {MODEL_OPTIONS.map(({ provider, model }) => (
                      <DropdownMenuItem
                        key={`${provider.id}:${model.id}`}
                        onSelect={() => {
                          setProviderId(provider.id)
                          setModelId(model.id)
                        }}
                        className={cn(
                          'flex items-start gap-3 rounded-xl px-2.5 py-2 text-left text-[11px] outline-none transition',
                          provider.id === providerId && model.id === modelId
                            ? 'bg-[#edf1ff] text-[#1c2451]'
                            : 'hover:bg-[#f4f6ff] hover:text-[#1c2451]'
                        )}
                      >
                        <span className="mt-0.5 flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border border-[#dfe5ff] bg-white">
                          <Sparkles className="h-4 w-4 text-[#4a6cff]" />
                        </span>
                        <div className="flex flex-1 flex-col leading-tight">
                          <span className="text-[12px] font-semibold text-[#1c2451]">{model.label}</span>
                          <span className="text-[10px] text-[#8c96bd]">{provider.name}</span>
                          {model.description ? (
                            <span className="mt-0.5 line-clamp-2 text-[10px] text-[#9aa3c7]">{model.description}</span>
                          ) : null}
                        </div>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                <button
                  type="button"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#dfe5ff] bg-white text-[#1c2451] shadow-sm transition hover:bg-[#f4f6ff]"
                  aria-label="Voice input"
                >
                  <Mic className="h-3.5 w-3.5" />
                </button>
                <Button
                  type="button"
                  onClick={() => void generateImages()}
                  disabled={isGenerating || (!prompt.trim() && !assistInput.trim())}
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-full text-base font-semibold text-white shadow-[0_14px_32px_rgba(74,108,255,0.32)] transition',
                    prompt.trim() || assistInput.trim()
                      ? 'bg-[#4a6cff] hover:bg-[#2f3fa0]'
                      : 'bg-[#aeb9e3] cursor-not-allowed'
                  )}
                  title={prompt.trim() || assistInput.trim() ? 'Generate (⌘/Ctrl + Enter)' : 'Enter a prompt first'}
                  aria-label="Generate"
                >
                  {isGenerating ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-7 w-7" />}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
