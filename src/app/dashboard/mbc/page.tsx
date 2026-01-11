'use client'

/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useMemo, useState } from 'react'
import {
  Brush,
  Camera,
  Check,
  Flame,
  LayoutGrid,
  Loader2,
  Palette,
  Sparkles,
  Upload,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { cn } from '@/lib/utils'

type ReferenceItem = {
  id: string
  title: string
  subtitle: string
  palette: string[]
  frameUrl: string
  inspiration: string
  tags: string[]
}

type MoodPreset = {
  id: string
  title: string
  description: string
  gradient: string
  keywords: string[]
}

const PRESETS: MoodPreset[] = [
  {
    id: 'neo-noir',
    title: 'Neo Noir Flux',
    description: 'Chromatic shadows, reflective surfaces, neon geometry.',
    gradient: 'linear-gradient(135deg, #111827 0%, #2563eb 50%, #f472b6 100%)',
    keywords: ['night reflections', 'breathing neon', 'staccato silhouettes'],
  },
  {
    id: 'pastel-dream',
    title: 'Pastel Dream',
    description: 'Cotton candy skies, soft diffusion, floating lens flare.',
    gradient: 'linear-gradient(135deg, #fbcfe8 0%, #fde68a 50%, #bae6fd 100%)',
    keywords: ['airy textiles', 'sun haze', 'gentle smiles'],
  },
  {
    id: 'industrial-glow',
    title: 'Industrial Glow',
    description: 'Brushed steel, amber tubes, grit with polish.',
    gradient: 'linear-gradient(135deg, #1f2937 0%, #4b5563 50%, #f59e0b 100%)',
    keywords: ['steam', 'warm highlights', 'mono-block shadows'],
  },
  {
    id: 'cosmic-vivid',
    title: 'Cosmic Vivid',
    description: 'Iridescent dust, ultraviolet gradients, kinetic light streaks.',
    gradient: 'linear-gradient(135deg, #7c3aed 0%, #ec4899 55%, #22d3ee 100%)',
    keywords: ['nebula texture', 'electric waves', 'glow edges'],
  },
]

const SAMPLE_REFERENCES: ReferenceItem[] = Array.from({ length: 6 }).map((_, index) => {
  const seed = `moodboard-${index}`
  return {
    id: seed,
    title: `Concept Frame ${index + 1}`,
    subtitle: index % 2 === 0 ? 'Hero moment' : 'Texture beat',
    palette: ['#2d6bff', '#8b5cf6', '#f97316', '#fef3c7'].slice(0, 3 + (index % 2)),
    frameUrl: `https://picsum.photos/seed/${seed}/640/360`,
    inspiration:
      index % 2 === 0
        ? 'Use reflective puddles and rim lights to anchor the subject in contrast.'
        : 'Layer translucent fabrics for depth; let light leak through uneven folds.',
    tags: index % 2 === 0 ? ['Night exterior', 'Motion blur'] : ['Studio', 'Soft focus'],
  }
})

export default function MoodboardComposerPage() {
  const [concept, setConcept] = useState(
    'AI wellness wearable launch with a focus on organic technology and tactile calm.'
  )
  const [presetId, setPresetId] = useState<string>('neo-noir')
  const [accentIntensity, setAccentIntensity] = useState<number>(65)
  const [textureWeight, setTextureWeight] = useState<number>(40)
  const [lightContrast, setLightContrast] = useState<number>(55)
  const [colorway, setColorway] = useState<string[]>(['#2d6bff', '#1d233f', '#e9edff', '#141f49'])
  const [isGenerating, setIsGenerating] = useState<boolean>(false)
  const [references, setReferences] = useState<ReferenceItem[]>(SAMPLE_REFERENCES)

  const selectedPreset = useMemo(
    () => PRESETS.find((item) => item.id === presetId) ?? PRESETS[0],
    [presetId]
  )

  const regenerateMoodboard = useCallback(() => {
    if (!concept.trim()) {
      return
    }
    setIsGenerating(true)
    setTimeout(() => {
      const updated = references.map((item, index) => {
        const nextSeed = `${presetId}-${index}-${Date.now()}`
        return {
          ...item,
          frameUrl: `https://picsum.photos/seed/${nextSeed}/640/360`,
          inspiration: `${selectedPreset.keywords[0]} infused with ${concept.split(' ')[0]}.`,
          tags:
            index % 2 === 0
              ? ['Location', selectedPreset.keywords[1] ?? 'texture']
              : ['Palette', selectedPreset.keywords[2] ?? 'moment'],
        }
      })
      setReferences(updated)
      setIsGenerating(false)
    }, 1000)
  }, [concept, presetId, references, selectedPreset.keywords])

  const shuffleColors = useCallback(() => {
    const paletteOptions = [
      ['#10172a', '#323f78', '#9aa7ff', '#f9faff'],
      ['#0f172a', '#5b21b6', '#f472b6', '#fcd34d'],
      ['#111827', '#6b7280', '#f97316', '#fde68a'],
      ['#082f49', '#0ea5e9', '#f0f9ff', '#e0f2fe'],
    ]
    setColorway(paletteOptions[Math.floor(Math.random() * paletteOptions.length)])
  }, [])

  return (
    <div className="min-h-screen bg-[#f4f7ff] px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-8">
        <header className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-8 shadow-[0_24px_48px_rgba(45,107,255,0.1)]">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#e8edff] px-3 py-1 text-xs font-semibold text-[#2d6bff]">
                <Palette className="h-4 w-4" />
                AI Moodboard Composer
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-[#152055] sm:text-4xl">
                Shape launch moodboards with adaptive palettes and lighting arcs
              </h1>
              <p className="text-sm leading-relaxed text-[#4f5d8f]">
                Pair your story concept with harmonized color sets, motion cues, and texture references. ClipNarrate assembles
                curated frames across tone presets so production teams align on atmosphere instantly.
              </p>
              <div className="flex flex-wrap gap-3 text-sm text-[#4f5d8f]">
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Sparkles className="h-4 w-4 text-[#2d6bff]" /> Palette intelligence
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Camera className="h-4 w-4 text-[#2d6bff]" /> Reference curation
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <LayoutGrid className="h-4 w-4 text-[#2d6bff]" /> {references.length} frames
                </span>
              </div>
            </div>
            <div className="grid w-full max-w-sm gap-4 rounded-2xl border border-[#2d6bff]/15 bg-gradient-to-br from-white to-[#f5f8ff] p-5 text-sm text-[#1c2451]">
              <div className="flex items-center justify-between">
                <span>Palette focus</span>
                <span className="text-lg font-semibold text-[#2d6bff]">{accentIntensity}%</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Texture weight</span>
                <span className="text-lg font-semibold">{textureWeight}%</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Contrast arc</span>
                <span className="text-lg font-semibold">{lightContrast}%</span>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                {colorway.map((tone) => (
                  <span
                    key={tone}
                    className="inline-flex h-6 min-w-[3rem] items-center justify-center rounded-full border border-white px-2 text-[0.65rem] font-bold uppercase tracking-[0.18em] text-[#10224f]"
                    style={{ backgroundColor: tone, color: '#fff' }}
                  >
                    {tone.replace('#', '').toUpperCase()}
                  </span>
                ))}
              </div>
              <Button type="button" variant="outline" className="border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]" onClick={shuffleColors}>
                Shuffle palette
              </Button>
            </div>
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-6">
            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-[#152055]">Concept brief</h2>
                  <p className="text-sm text-[#5a6696]">Capture intent, energy, and target audience. We iterate the visual mix.</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button type="button" variant="outline" className="border-[#c9d4ff] text-[#1f2c61] hover:bg-[#edf1ff]">
                    <Upload className="mr-2 h-4 w-4" /> Add brand guide
                  </Button>
                  <Button
                    type="button"
                    className="rounded-full bg-[#2d6bff] px-6 py-2 text-sm font-semibold text-white shadow-[0_18px_36px_rgba(45,107,255,0.28)] hover:brightness-105"
                    onClick={regenerateMoodboard}
                    disabled={isGenerating}
                  >
                    {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                    Refresh moodboard
                  </Button>
                </div>
              </div>

              <textarea
                value={concept}
                onChange={(event) => setConcept(event.target.value)}
                className="mt-4 h-40 w-full resize-none rounded-2xl border border-[#cdd6ff] bg-[#f9fbff] px-4 py-4 text-sm leading-relaxed text-[#1c2554] outline-none focus:ring-2 focus:ring-[#2d6bff]/40"
              />

              <div className="mt-6 grid gap-5 rounded-2xl border border-[#dfe4ff] bg-[#f8faff] p-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between text-sm text-[#1b2753]">
                      <span>Accent intensity</span>
                      <span className="text-xs text-[#5e6aa0]">{accentIntensity}%</span>
                    </div>
                    <Slider
                      min={30}
                      max={90}
                      step={5}
                      value={[accentIntensity]}
                      onValueChange={(value) => setAccentIntensity(value[0] ?? accentIntensity)}
                      className="mt-3 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#2d6bff]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-sm text-[#1b2753]">
                      <span>Texture layering</span>
                      <span className="text-xs text-[#5e6aa0]">{textureWeight}%</span>
                    </div>
                    <Slider
                      min={10}
                      max={80}
                      step={5}
                      value={[textureWeight]}
                      onValueChange={(value) => setTextureWeight(value[0] ?? textureWeight)}
                      className="mt-3 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#5c7dff]"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-sm text-[#1b2753]">
                    <span>Light contrast</span>
                    <span className="text-xs text-[#5e6aa0]">{lightContrast}%</span>
                  </div>
                  <Slider
                    min={0}
                    max={100}
                    step={5}
                    value={[lightContrast]}
                    onValueChange={(value) => setLightContrast(value[0] ?? lightContrast)}
                    className="mt-3 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#7a99ff]"
                  />
                </div>
              </div>

              <div className="mt-6">
                <h3 className="text-sm font-semibold uppercase tracking-[0.24em] text-[#6c78a0]">Tone presets</h3>
                <div className="mt-4 grid gap-3 md:grid-cols-4">
                  {PRESETS.map((preset) => {
                    const active = preset.id === presetId
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setPresetId(preset.id)}
                        className={cn(
                          'relative overflow-hidden rounded-2xl border px-4 py-4 text-left text-xs transition',
                          active
                            ? 'border-[#2d6bff] bg-[#eef3ff] text-[#1b2259] shadow-[0_14px_24px_rgba(45,107,255,0.16)]'
                            : 'border-[#e1e6ff] bg-[#f8faff] text-[#59659b] hover:border-[#cdd4ff] hover:bg-white'
                        )}
                      >
                        <span className="absolute inset-0 opacity-60" style={{ background: preset.gradient }} />
                        <span className="relative block text-sm font-semibold">{preset.title}</span>
                        <span className="relative mt-2 block text-[0.7rem] text-[#1f2c61]/80">{preset.description}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <div className="flex items-center justify-between text-sm text-[#1b2753]">
                <h3 className="text-lg font-semibold">Reference grid</h3>
                <span className="text-xs text-[#5d6796]">Atmospheric curation</span>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {references.map((item) => (
                  <div key={item.id} className="group flex flex-col gap-3 rounded-2xl border border-[#e1e6ff] bg-white p-3 transition hover:-translate-y-0.5 hover:border-[#cdd4ff] hover:shadow-[0_12px_24px_rgba(21,32,85,0.12)]">
                    <div className="relative overflow-hidden rounded-xl border border-[#d9e0ff]">
                      <img src={item.frameUrl} alt={item.title} className="h-40 w-full object-cover transition group-hover:scale-105" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/20 to-transparent opacity-0 transition group-hover:opacity-100" />
                      <div className="absolute bottom-3 left-3 flex items-center gap-2 text-xs font-semibold text-white">
                        <Brush className="h-4 w-4" /> {item.subtitle}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-[#1c2554]">{item.title}</h4>
                        <span className="rounded-full bg-[#eef2ff] px-3 py-1 text-[0.6rem] font-semibold uppercase tracking-[0.22em] text-[#5b65a2]">
                          {selectedPreset.title.split(' ')[0]}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#4c598c]">{item.inspiration}</p>
                      <div className="flex flex-wrap gap-2 text-xs text-[#59659b]">
                        {item.tags.map((tag) => (
                          <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-[#eef1ff] px-3 py-1">
                            <Check className="h-3 w-3 text-[#2d6bff]" /> {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#6b76a5]">
                      <span>{selectedPreset.keywords[0]}</span>
                      <span>{selectedPreset.keywords[1]}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <aside className="space-y-6">
            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-5 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <h3 className="text-lg font-semibold text-[#152055]">Preset intelligence</h3>
              <p className="mt-2 text-sm text-[#5a6696]">Each tone influences lighting, material focus, and motion notes.</p>
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-[#e0e5ff] bg-[#f5f7ff] px-4 py-4 text-sm text-[#1d2750]">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#66729d]">
                    <Flame className="h-4 w-4 text-[#f97316]" /> Primary keywords
                  </div>
                  <ul className="mt-3 space-y-2">
                    {selectedPreset.keywords.map((keyword) => (
                      <li key={keyword} className="rounded-xl bg-white px-3 py-2 text-[#1c2554]">• {keyword}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl border border-[#e0e5ff] bg-[#f5f7ff] px-4 py-4 text-sm text-[#1d2750]">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#66729d]">
                    <Sparkles className="h-4 w-4 text-[#2d6bff]" /> Deliverables
                  </div>
                  <ul className="mt-3 space-y-2 text-[#4a5788]">
                    <li>• Export palette tokens</li>
                    <li>• Shareable PDF moodboard</li>
                    <li>• Motion cue annotations</li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-5 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <h3 className="text-lg font-semibold text-[#152055]">Team workflow</h3>
              <ul className="mt-4 space-y-3 text-sm text-[#516097]">
                <li className="rounded-2xl bg-[#f6f8ff] px-4 py-3">• Send color tokens to product design.</li>
                <li className="rounded-2xl bg-[#f6f8ff] px-4 py-3">• Attach reference stills to storyboard beats.</li>
                <li className="rounded-2xl bg-[#f6f8ff] px-4 py-3">• Auto-sync with ClipNarrate set deck package.</li>
              </ul>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button type="button" variant="outline" className="border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]">
                  Export deck
                </Button>
                <Button type="button" variant="ghost" className="text-[#2d6bff] hover:bg-[#eef2ff]">
                  Share with team
                </Button>
              </div>
            </div>
          </aside>
        </section>
      </div>
    </div>
  )
}
