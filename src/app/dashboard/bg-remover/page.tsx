'use client'

/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp,
  ChevronDown,
  Download,
  History,
  Home,
  Image as ImageIcon,
  Loader2,
  Mic,
  Sparkles,
  Upload,
  Users,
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
  { id: '9:16', label: 'Portrait' },
]

type BgModelOption = {
  id: string
  label: string
}

const BG_MODELS: BgModelOption[] = [
  { id: 'bg-remover-v1', label: 'BG Remover v1' },
  { id: 'bg-remover-v2', label: 'BG Remover v2' },
]

type BackgroundMode = 'transparent' | 'solid' | 'gradient' | 'image'

type ProcessedResult = {
  id: string
  createdAt: number
  status: 'processing' | 'ready'
  foregroundPngUrl: string
  compositePngUrl: string
  threshold: number
  softness: number
  backgroundMode: BackgroundMode
  colorA: string
  colorB: string
  modelId: string
  ratioId: string
}

function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  return await new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.crossOrigin = 'anonymous'
    img.src = src
  })
}

function hexToRgb(hex: string) {
  const normalized = hex.replace('#', '').trim()
  const full = normalized.length === 3 ? normalized.split('').map((c) => c + c).join('') : normalized
  const num = parseInt(full, 16)
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  }
}

function rgbToHex(r: number, g: number, b: number) {
  const toHex = (n: number) => n.toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

export default function BgRemoverPage() {
  const [assistInput, setAssistInput] = useState('')
  const [activeNavTab, setActiveNavTab] = useState<NavTabKey>('home')

  const [chipReference, setChipReference] = useState<boolean>(false)
  const [chipEnhance, setChipEnhance] = useState<boolean>(false)
  const [composerRatioId, setComposerRatioId] = useState<string>(COMPOSER_RATIOS[0]?.id ?? '16:9')
  const [modelId, setModelId] = useState<string>(BG_MODELS[0]?.id ?? 'bg-remover-v1')

  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [sourceUrl, setSourceUrl] = useState<string | null>(null)

  const [backgroundMode, setBackgroundMode] = useState<BackgroundMode>('transparent')
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null)
  const [backgroundUrl, setBackgroundUrl] = useState<string | null>(null)

  const [threshold, setThreshold] = useState<number>(0.78)
  const [softness, setSoftness] = useState<number>(0.12)

  const [colorA, setColorA] = useState<string>('#2d6bff')
  const [colorB, setColorB] = useState<string>('#ffffff')

  const [results, setResults] = useState<ProcessedResult[]>([])
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null)

  const [isGenerating, setIsGenerating] = useState(false)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const sourceInputRef = useRef<HTMLInputElement | null>(null)
  const bgInputRef = useRef<HTMLInputElement | null>(null)

  const revokeUrl = useCallback((url: string | null) => {
    if (url) URL.revokeObjectURL(url)
  }, [])

  useEffect(() => {
    return () => {
      revokeUrl(sourceUrl)
      revokeUrl(backgroundUrl)
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [backgroundUrl, revokeUrl, sourceUrl])

  const selectedResult = useMemo(() => {
    return results.find((item) => item.id === selectedResultId) ?? null
  }, [results, selectedResultId])

  const activeRatio = useMemo(() => {
    return COMPOSER_RATIOS.find((entry) => entry.id === composerRatioId) ?? COMPOSER_RATIOS[0]
  }, [composerRatioId])

  const aspectMeta = useMemo(() => {
    const id = composerRatioId
    const orientation = id === '1:1' ? 'square' : id === '9:16' ? 'portrait' : 'landscape'
    return { id, label: activeRatio?.label ?? id, orientation }
  }, [activeRatio?.label, composerRatioId])

  const selectedModel = useMemo(() => {
    return BG_MODELS.find((entry) => entry.id === modelId) ?? BG_MODELS[0]
  }, [modelId])

  const canGenerate = useMemo(() => {
    return Boolean(sourceUrl) && !isGenerating
  }, [isGenerating, sourceUrl])

  const processSource = useCallback(
    (file: File | null) => {
      if (!file) return false
      if (!file.type.startsWith('image/')) return false
      if (file.size > 25 * 1024 * 1024) return false

      setSourceFile(file)
      setChipReference(true)
      revokeUrl(sourceUrl)
      setSourceUrl(URL.createObjectURL(file))
      return true
    },
    [revokeUrl, sourceUrl]
  )

  const handleUploadSource: React.ChangeEventHandler<HTMLInputElement> = useCallback(
    (event) => {
      const file = event.target.files?.[0] ?? null
      const accepted = processSource(file)
      if (accepted) event.target.value = ''
    },
    [processSource]
  )

  const handleDropSource: React.DragEventHandler<HTMLDivElement> = useCallback(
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
    revokeUrl(sourceUrl)
    setSourceUrl(null)
    if (sourceInputRef.current) sourceInputRef.current.value = ''
  }, [revokeUrl, sourceUrl])

  const processBackground = useCallback(
    (file: File | null) => {
      if (!file) return false
      if (!file.type.startsWith('image/')) return false
      if (file.size > 25 * 1024 * 1024) return false

      setBackgroundFile(file)
      revokeUrl(backgroundUrl)
      setBackgroundUrl(URL.createObjectURL(file))
      setBackgroundMode('image')
      return true
    },
    [backgroundUrl, revokeUrl]
  )

  const handleUploadBackground: React.ChangeEventHandler<HTMLInputElement> = useCallback(
    (event) => {
      const file = event.target.files?.[0] ?? null
      const accepted = processBackground(file)
      if (accepted) event.target.value = ''
    },
    [processBackground]
  )

  const clearBackground = useCallback(() => {
    setBackgroundFile(null)
    revokeUrl(backgroundUrl)
    setBackgroundUrl(null)
    if (bgInputRef.current) bgInputRef.current.value = ''
    if (backgroundMode === 'image') setBackgroundMode('transparent')
  }, [backgroundMode, backgroundUrl, revokeUrl])

  const computeForegroundPng = useCallback(async () => {
    if (!sourceUrl) return null

    const img = await loadImage(sourceUrl)
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth || img.width
    canvas.height = img.naturalHeight || img.height

    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0)

    const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const arr = data.data

    const t = clamp01(threshold)
    const s = Math.max(0.001, clamp01(softness))
    const low = Math.max(0, t - s)

    for (let i = 0; i < arr.length; i += 4) {
      const r = arr[i] ?? 0
      const g = arr[i + 1] ?? 0
      const b = arr[i + 2] ?? 0
      const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255

      // Remove bright backgrounds: alpha ramps to 0 as luma approaches threshold
      const alpha = luma >= t ? 0 : luma <= low ? 1 : 1 - (luma - low) / (t - low)
      arr[i + 3] = Math.round(alpha * 255)
    }

    ctx.putImageData(data, 0, 0)
    return canvas.toDataURL('image/png')
  }, [sourceUrl, softness, threshold])

  const compositePng = useCallback(
    async (foregroundPngUrl: string) => {
      const fg = await loadImage(foregroundPngUrl)
      const canvas = document.createElement('canvas')
      canvas.width = fg.naturalWidth || fg.width
      canvas.height = fg.naturalHeight || fg.height

      const ctx = canvas.getContext('2d')
      if (!ctx) return null

      if (backgroundMode === 'solid') {
        ctx.fillStyle = colorA
        ctx.fillRect(0, 0, canvas.width, canvas.height)
      } else if (backgroundMode === 'gradient') {
        const a = hexToRgb(colorA)
        const b = hexToRgb(colorB)
        const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
        grad.addColorStop(0, rgbToHex(a.r, a.g, a.b))
        grad.addColorStop(1, rgbToHex(b.r, b.g, b.b))
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, canvas.width, canvas.height)
      } else if (backgroundMode === 'image' && backgroundUrl) {
        const bg = await loadImage(backgroundUrl)
        const scale = Math.max(canvas.width / bg.width, canvas.height / bg.height)
        const w = bg.width * scale
        const h = bg.height * scale
        const x = (canvas.width - w) / 2
        const y = (canvas.height - h) / 2
        ctx.drawImage(bg, x, y, w, h)
      } else {
        // transparent -> do nothing
      }

      ctx.drawImage(fg, 0, 0)
      return canvas.toDataURL('image/png')
    },
    [backgroundMode, backgroundUrl, colorA, colorB]
  )

  const handleGenerate = useCallback(async () => {
    if (!sourceUrl || isGenerating) return

    setIsGenerating(true)
    if (timeoutRef.current) clearTimeout(timeoutRef.current)

    try {
      const id = `${Date.now()}`
      const fg = await computeForegroundPng()
      if (!fg) {
        setIsGenerating(false)
        return
      }
      const composite = await compositePng(fg)
      if (!composite) {
        setIsGenerating(false)
        return
      }

      const next: ProcessedResult = {
        id,
        createdAt: Date.now(),
        status: 'processing',
        foregroundPngUrl: fg,
        compositePngUrl: composite,
        threshold,
        softness,
        backgroundMode,
        colorA,
        colorB,
        modelId,
        ratioId: composerRatioId,
      }

      setResults((prev) => [next, ...prev])
      setSelectedResultId(id)

      timeoutRef.current = setTimeout(() => {
        setResults((prev) => prev.map((item) => (item.id === id ? { ...item, status: 'ready' } : item)))
        setIsGenerating(false)
      }, 900)
    } catch {
      setIsGenerating(false)
    }
  }, [
    backgroundMode,
    colorA,
    colorB,
    compositePng,
    composerRatioId,
    computeForegroundPng,
    isGenerating,
    softness,
    sourceUrl,
    threshold,
    modelId,
  ])

  const handleDownload = useCallback((item: ProcessedResult) => {
    const link = document.createElement('a')
    link.href = item.compositePngUrl
    link.download = `bg-remover-${item.id}.png`
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }, [])

  return (
    <div className="min-h-screen bg-[#f5f7ff]">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 pb-24 pt-6 md:px-8">
        <header className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-7 shadow-[0_24px_48px_rgba(88,112,255,0.12)]">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#e8efff] px-3 py-1 text-xs font-semibold text-[#2d6bff]">
                <Wand2 className="h-4 w-4" />
                Background Remover
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#131c45] sm:text-3xl">Remove & replace backgrounds</h1>
              <p className="text-sm leading-relaxed text-[#4f5c90]">
                Upload an image, remove the background, then export a PNG with transparency or a new background.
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
              <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-10 shadow-sm">
                <div className="mx-auto max-w-lg text-center">
                  <div className="text-sm font-semibold text-[#2d6bff]">{activeNavTab === 'history' ? 'History' : 'Public'}</div>
                  <h2 className="mt-2 text-2xl font-semibold text-[#131e47]">Nothing here yet</h2>
                  <p className="mt-2 text-sm text-[#5a6696]">Create your first background removal in the Home tab.</p>
                </div>
              </div>
            ) : (
              <>
                <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-sm">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-semibold text-[#131e47]">Preview</h2>
                      <p className="text-sm text-[#59659b]">Original on the left, processed result on the right.</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="border-[#c9d4ff] text-[#23316a] hover:bg-[#edf1ff]"
                        onClick={() => sourceInputRef.current?.click()}
                      >
                        <Upload className="mr-2 h-4 w-4" /> Upload
                      </Button>
                      {sourceUrl ? (
                        <Button type="button" variant="ghost" className="text-[#2d6bff] hover:bg-[#eef2ff]" onClick={clearSource}>
                          <X className="mr-2 h-4 w-4" /> Clear
                        </Button>
                      ) : null}
                      <input ref={sourceInputRef} type="file" accept="image/*" onChange={handleUploadSource} className="hidden" />
                    </div>
                  </div>

                  <div className="mt-5 grid gap-4 lg:grid-cols-2">
                    <div
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={handleDropSource}
                      className={cn(
                        'relative overflow-hidden rounded-2xl border border-dashed border-[#bfc8ff] bg-[#f7f9ff] p-4',
                        sourceUrl ? 'border-solid bg-white p-0' : ''
                      )}
                    >
                      {sourceUrl ? (
                        <img src={sourceUrl} alt="Original" className="w-full rounded-2xl object-contain" />
                      ) : (
                        <div className="flex h-64 flex-col items-center justify-center gap-3 text-center text-sm text-[#4e5b8e]">
                          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#e8edff] text-[#2d6bff]">
                            <ImageIcon className="h-8 w-8" />
                          </div>
                          <div>
                            <p className="font-semibold text-[#1c2554]">Drop an image here</p>
                            <p className="mt-1 text-xs text-[#5e6aa0]">PNG, JPG, WEBP • up to 25MB</p>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="relative overflow-hidden rounded-2xl border border-[#d7defc] bg-white p-4">
                      {selectedResult ? (
                        <div>
                          <div className="flex items-center justify-between">
                            <div className="text-sm font-semibold text-[#131e47]">{selectedResult.status === 'ready' ? 'Ready' : 'Processing…'}</div>
                            <Button
                              type="button"
                              variant="outline"
                              className="border-[#cdd4ff] text-[#1d2d68] hover:bg-[#eef2ff]"
                              onClick={() => handleDownload(selectedResult)}
                            >
                              <Download className="mr-2 h-4 w-4" /> Download
                            </Button>
                          </div>
                          <div className="mt-4 overflow-hidden rounded-2xl border border-[#e1e6ff] bg-[linear-gradient(45deg,#eef2ff_25%,transparent_25%,transparent_75%,#eef2ff_75%,#eef2ff),linear-gradient(45deg,#eef2ff_25%,transparent_25%,transparent_75%,#eef2ff_75%,#eef2ff)] bg-[length:24px_24px] bg-[position:0_0,12px_12px]">
                            <img src={selectedResult.compositePngUrl} alt="Processed" className="w-full object-contain" />
                          </div>
                        </div>
                      ) : (
                        <div className="flex h-64 flex-col items-center justify-center gap-3 text-center text-sm text-[#4e5b8e]">
                          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#e8edff] text-[#2d6bff]">
                            <Sparkles className="h-8 w-8" />
                          </div>
                          <div>
                            <p className="font-semibold text-[#1c2554]">No output yet</p>
                            <p className="mt-1 text-xs text-[#5e6aa0]">Upload an image, then press Generate.</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-sm">
                  <div className="flex items-center justify-between text-sm text-[#1b2753]">
                    <h3 className="text-lg font-semibold">Exports</h3>
                    <span className="text-xs text-[#5e6aa0]">Newest first</span>
                  </div>

                  {results.length === 0 ? (
                    <div className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-dashed border-[#cdd4ff] bg-[#f8faff] px-6 py-10 text-center text-sm text-[#59659b]">
                      <Sparkles className="h-6 w-6 text-[#2d6bff]" />
                      No exports yet. Generate your first background removal.
                    </div>
                  ) : (
                    <div className="mt-6 grid gap-4">
                      {results.map((item) => {
                        const active = item.id === selectedResultId
                        const modelLabel = BG_MODELS.find((m) => m.id === item.modelId)?.label ?? 'Model'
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
                              <img src={item.compositePngUrl} alt="Export" className="h-full w-full object-cover transition group-hover:scale-105" />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent" />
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
                                    Threshold: {Math.round(item.threshold * 100)}%
                                  </span>
                                  <span className="rounded-full bg-[#eef2ff] px-3 py-1 font-semibold text-[#1d2d68]">
                                    Softness: {Math.round(item.softness * 100)}%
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
                                  Download
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  className="text-[#2d6bff] hover:bg-[#eef2ff]"
                                  onClick={() => setSelectedResultId(item.id)}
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
              </>
            )}
          </div>

          {activeNavTab === 'home' ? (
            <aside className="relative w-[420px] shrink-0 border-l border-[#e2e7ff] bg-white text-[#1c2451] hidden lg:block">
              <div className="flex h-full flex-col">
                <div className="flex items-center justify-between border-b border-[#eef1ff] px-8 py-6">
                  <h2 className="text-sm font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Settings</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setThreshold(0.78)
                      setSoftness(0.12)
                      setBackgroundMode('transparent')
                      setColorA('#2d6bff')
                      setColorB('#ffffff')
                      setChipEnhance(false)
                    }}
                    className="text-xs font-medium text-[#4a6cff] transition hover:text-[#2f3fa0]"
                  >
                    Reset
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-8 pb-32">
                  <section className="mt-6 rounded-[24px] border border-[#d9e0ff] bg-gradient-to-br from-white via-[#f7f8ff] to-[#e8edff] px-4 py-4 shadow-[0_16px_32px_rgba(57,72,132,0.12)]">
                    <div className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm">
                      <div className="min-w-0">
                        <p className="text-[0.55rem] font-semibold uppercase tracking-[0.3em] text-[#9aa4d0]">Background</p>
                        <h3 className="mt-1 truncate text-base font-semibold text-[#1c2451]">{backgroundMode}</h3>
                        <p className="mt-1 text-[0.7rem] text-[#66739e]">Choose how the output background looks.</p>
                      </div>
                      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#edf1ff] text-[#2d6bff]">
                        <ImageIcon className="h-5 w-5" />
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2">
                      {([
                        { id: 'transparent', label: 'Transparent' },
                        { id: 'solid', label: 'Solid' },
                        { id: 'gradient', label: 'Gradient' },
                        { id: 'image', label: 'Image' },
                      ] as { id: BackgroundMode; label: string }[]).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setBackgroundMode(m.id)}
                          className={cn(
                            'rounded-xl border border-[#dde3ff] bg-white px-3 py-2 text-left text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-[#5c69a7] transition hover:border-[#c3cffc] hover:text-[#3040a2]',
                            backgroundMode === m.id ? 'border-[#4a6cff] bg-[#ecf1ff] text-[#243292] shadow-[0_6px_14px_rgba(74,108,255,0.2)]' : ''
                          )}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {backgroundMode === 'image' ? (
                      <div className="mt-4 rounded-2xl border border-[#e4e8ff] bg-white px-4 py-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[#7e8bb0]">Background image</div>
                            <div className="mt-1 text-sm font-semibold text-[#1c2451] truncate">{backgroundFile?.name ?? 'None selected'}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button type="button" variant="outline" className="border-[#dfe5ff]" onClick={() => bgInputRef.current?.click()}>
                              <Upload className="mr-2 h-4 w-4" />
                              Upload
                            </Button>
                            {backgroundUrl ? (
                              <Button type="button" variant="ghost" className="text-[#2d6bff] hover:bg-[#eef2ff]" onClick={clearBackground}>
                                <X className="mr-2 h-4 w-4" /> Clear
                              </Button>
                            ) : null}
                          </div>
                          <input ref={bgInputRef} type="file" accept="image/*" onChange={handleUploadBackground} className="hidden" />
                        </div>
                        {backgroundUrl ? (
                          <div className="mt-3 overflow-hidden rounded-2xl border border-[#e4e8ff]">
                            <img src={backgroundUrl} alt="Background" className="h-40 w-full object-cover" />
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {backgroundMode === 'solid' ? (
                      <div className="mt-4 rounded-2xl border border-[#e4e8ff] bg-white px-4 py-4">
                        <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[#7e8bb0]">Color</div>
                        <div className="mt-3 flex items-center gap-3">
                          <input type="color" value={colorA} onChange={(e) => setColorA(e.target.value)} className="h-10 w-16 rounded-xl border border-[#e4e8ff]" />
                          <div className="text-sm font-semibold text-[#1c2451]">{colorA}</div>
                        </div>
                      </div>
                    ) : null}

                    {backgroundMode === 'gradient' ? (
                      <div className="mt-4 rounded-2xl border border-[#e4e8ff] bg-white px-4 py-4">
                        <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[#7e8bb0]">Gradient</div>
                        <div className="mt-3 grid grid-cols-2 gap-3">
                          <div className="flex items-center gap-3">
                            <input type="color" value={colorA} onChange={(e) => setColorA(e.target.value)} className="h-10 w-16 rounded-xl border border-[#e4e8ff]" />
                            <div className="text-sm font-semibold text-[#1c2451]">A</div>
                          </div>
                          <div className="flex items-center gap-3">
                            <input type="color" value={colorB} onChange={(e) => setColorB(e.target.value)} className="h-10 w-16 rounded-xl border border-[#e4e8ff]" />
                            <div className="text-sm font-semibold text-[#1c2451]">B</div>
                          </div>
                        </div>
                        <div
                          className="mt-3 h-12 w-full rounded-2xl border border-[#e4e8ff]"
                          style={{ backgroundImage: `linear-gradient(135deg, ${colorA}, ${colorB})` }}
                        />
                      </div>
                    ) : null}
                  </section>

                  <section className="mt-6 space-y-6">
                    <div className="rounded-2xl border border-[#e2e9ff] bg-white p-5 shadow-[0_18px_42px_rgba(41,65,101,0.08)]">
                      <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.24em] text-[#7e8bb0]">
                        <span>Threshold</span>
                        <span className="rounded-full bg-[#eff3ff] px-3 py-1 text-xs font-semibold text-[#4157d0]">{Math.round(threshold * 100)}%</span>
                      </div>
                      <p className="mt-2 text-xs text-[#66739e]">Higher removes more of bright backgrounds.</p>
                      <Slider value={[threshold]} onValueChange={(v) => setThreshold(v[0] ?? threshold)} max={1} step={0.01} className="mt-4" />
                    </div>

                    <div className="rounded-2xl border border-[#e2e9ff] bg-white p-5 shadow-[0_18px_42px_rgba(41,65,101,0.08)]">
                      <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.24em] text-[#7e8bb0]">
                        <span>Softness</span>
                        <span className="rounded-full bg-[#eff3ff] px-3 py-1 text-xs font-semibold text-[#4157d0]">{Math.round(softness * 100)}%</span>
                      </div>
                      <p className="mt-2 text-xs text-[#66739e]">Feather the edge of the cutout.</p>
                      <Slider value={[softness]} onValueChange={(v) => setSoftness(v[0] ?? softness)} max={0.35} step={0.01} className="mt-4" />
                    </div>
                  </section>
                </div>
              </div>
            </aside>
          ) : null}
        </div>

        <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-5 pointer-events-none">
          <div className="pointer-events-auto ml-10 w-full max-w-4xl space-y-3">
            {chipReference && sourceUrl ? (
              <div className="inline-flex max-w-xs items-center gap-2 rounded-full border border-[#dfe5ff] bg-white/95 px-2.5 py-1.5 text-[10px] text-[#1c2451] shadow-sm">
                <div className="relative h-7 w-7 overflow-hidden rounded-lg border border-[#dfe5ff] bg-[#f5f7ff]">
                  <div className="flex h-full w-full items-center justify-center text-[#4a6cff]">
                    <ImageIcon className="h-4 w-4" />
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
                  placeholder="Describe your desired background..."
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

                  <input ref={sourceInputRef} type="file" accept="image/*" onChange={handleUploadSource} className="hidden" />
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
                          <Wand2 className="h-4 w-4 text-[#4a6cff]" />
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
                      {BG_MODELS.map((model) => (
                        <DropdownMenuItem
                          key={model.id}
                          onSelect={() => setModelId(model.id)}
                          className={cn(
                            'flex items-start gap-3 rounded-xl px-2.5 py-2 text-left text-[11px] outline-none transition',
                            model.id === modelId ? 'bg-[#edf1ff] text-[#1c2451]' : 'hover:bg-[#f4f6ff] hover:text-[#1c2451]'
                          )}
                        >
                          <span className="mt-0.5 flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border border-[#dfe5ff] bg-white">
                            <Wand2 className="h-4 w-4 text-[#4a6cff]" />
                          </span>
                          <div className="flex flex-1 flex-col leading-tight">
                            <span className="text-[12px] font-semibold text-[#1c2451]">{model.label}</span>
                            <span className="text-[10px] text-[#8b96c1]">Background removal model</span>
                          </div>
                          {model.id === modelId ? (
                            <span className="ml-auto mt-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#4a6cff]/10 text-[#4a6cff]">
                              <span className="h-2 w-2 rounded-full bg-[#4a6cff]" />
                            </span>
                          ) : null}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <button
                    type="button"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#dfe5ff] bg-white text-[#1c2451] shadow-sm transition hover:bg-[#f4f6ff]"
                    aria-label="Voice input"
                  >
                    <Mic className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleGenerate}
                    disabled={!canGenerate}
                    className={cn(
                      'inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#2d6bff] text-white shadow-lg shadow-[#2d6bff]/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-[#c9d2ff] disabled:shadow-none',
                      isGenerating && 'pointer-events-none'
                    )}
                    aria-label="Generate"
                  >
                    {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
