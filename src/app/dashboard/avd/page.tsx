'use client'

/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  Globe2,
  Languages,
  Loader2,
  Mic2,
  Pause,
  Play,
  Sparkles,
  Volume2,
  Waves,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { cn } from '@/lib/utils'

type PerformancePresetId = 'heroic' | 'documentary' | 'playful' | 'whispered'

type PerformancePreset = {
  id: PerformancePresetId
  title: string
  description: string
  toneWords: string[]
  waveformColor: string
}

const PERFORMANCE_PRESETS: PerformancePreset[] = [
  {
    id: 'heroic',
    title: 'Heroic Trailer',
    description: 'Resolve, projection, and cinematic gravitas for trailers or key art.',
    toneWords: ['commanding', 'edge grit', 'impact'],
    waveformColor: '#f97316',
  },
  {
    id: 'documentary',
    title: 'Documentary Calm',
    description: 'Measured clarity with warmth and steady pacing.',
    toneWords: ['steady', 'curious', 'reassuring'],
    waveformColor: '#38bdf8',
  },
  {
    id: 'playful',
    title: 'Playful Promo',
    description: 'Upbeat rhythm, bright emojis, smile within every word.',
    toneWords: ['sparkle', 'bounce', 'friendly'],
    waveformColor: '#f472b6',
  },
  {
    id: 'whispered',
    title: 'Whispered Secret',
    description: 'ASMR-level intimacy with breathy textures and slow pacing.',
    toneWords: ['hushed', 'micro phrases', 'ultra close'],
    waveformColor: '#a855f7',
  },
]

const SAMPLE_LINES = [
  'Today we unveil a companion that listens, learns, and lifts every ambition.',
  'Across the archipelago, voices of the future are echoing toward the horizon.',
  'Within every heartbeat lies a story of resilience ready to be heard.',
]

const LANG_OPTIONS = ['English (US)', 'English (UK)', 'Spanish', 'French', 'Hindi', 'Japanese']
const EMOTION_INTENSITY_LABELS = ['Subtle', 'Balanced', 'Expressive', 'Peak']

const randomWaveSeed = (seed: string) => `https://picsum.photos/seed/${seed}/960/200`

export default function AdaptiveVoiceDirectorPage() {
  const [script, setScript] = useState(
    'Introducing LUNA, the wearable that harmonizes circadian rhythm with intuitive guidance. Tap to begin your journey.'
  )
  const [presetId, setPresetId] = useState<PerformancePresetId>('documentary')
  const [language, setLanguage] = useState<string>('English (US)')
  const [emotionIntensity, setEmotionIntensity] = useState<number>(1.4)
  const [pace, setPace] = useState<number>(0.95)
  const [breathiness, setBreathiness] = useState<number>(0.22)
  const [waveformUrl, setWaveformUrl] = useState<string>(randomWaveSeed('documentary'))
  const [isGenerating, setIsGenerating] = useState<boolean>(false)
  const [lastPreview, setLastPreview] = useState<string | null>(null)
  const [queue, setQueue] = useState<string[]>([])

  const preset = useMemo(
    () => PERFORMANCE_PRESETS.find((item) => item.id === presetId) ?? PERFORMANCE_PRESETS[0],
    [presetId]
  )

  useEffect(() => {
    setWaveformUrl(randomWaveSeed(`${presetId}-${Date.now()}`))
  }, [presetId])

  const cycleSampleLine = useCallback(() => {
    const pick = SAMPLE_LINES[Math.floor(Math.random() * SAMPLE_LINES.length)]
    setScript(pick)
  }, [])

  const renderPreview = useCallback(() => {
    if (!script.trim()) {
      return
    }

    setIsGenerating(true)
    const jobId = `${presetId}-${Date.now()}`
    setQueue((current) => [jobId, ...current.slice(0, 4)])

    setTimeout(() => {
      setIsGenerating(false)
      setLastPreview(jobId)
      setWaveformUrl(randomWaveSeed(jobId))
    }, 1200)
  }, [presetId, script])

  return (
    <div className="min-h-screen bg-[#f5f7ff] px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-8">
        <header className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-8 shadow-[0_24px_48px_rgba(45,107,255,0.1)]">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#e7edff] px-3 py-1 text-xs font-semibold text-[#2d6bff]">
                <Mic2 className="h-4 w-4" /> Adaptive Voice Director
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-[#152055] sm:text-4xl">
                Direct multilingual voiceovers with emotion loops and pacing control
              </h1>
              <p className="text-sm leading-relaxed text-[#4f5d8f]">
                Introduce scripts, assign tonal presets, and guide performance envelopes before recording. ClipNarrate synthesizes
                multilingual passes so creative teams validate performance without booking talent first.
              </p>
              <div className="flex flex-wrap gap-3 text-sm text-[#4f5d8f]">
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Sparkles className="h-4 w-4 text-[#2d6bff]" /> Emotion & pacing maps
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Globe2 className="h-4 w-4 text-[#2d6bff]" /> {language}
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Volume2 className="h-4 w-4 text-[#2d6bff]" /> {preset.toneWords[0]}
                </span>
              </div>
            </div>

            <div className="grid w-full max-w-sm gap-4 rounded-2xl border border-[#2d6bff]/15 bg-gradient-to-br from-white to-[#f5f8ff] p-5 text-sm text-[#1c2451]">
              <div className="flex items-center justify-between">
                <span>Emotion intensity</span>
                <span className="text-lg font-semibold text-[#2d6bff]">{Math.round(emotionIntensity * 100)}%</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Speech pace</span>
                <span className="text-lg font-semibold">{pace.toFixed(2)}x</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Breathiness</span>
                <span className="text-lg font-semibold">{Math.round(breathiness * 100)}%</span>
              </div>
              <div className="rounded-2xl border border-[#e0e6ff] bg-[#f4f6ff] px-4 py-3 text-xs text-[#5a6696]">
                {queue.length ? `In queue: ${queue.length} render(s). Latest preview ${lastPreview ? 'ready' : 'pending'}…` : 'Queue is idle. Generate a render to populate references.'}
              </div>
            </div>
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-6">
            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-[#152055]">Script canvas</h2>
                  <p className="text-sm text-[#5a6696]">Refine copy and interpret emphasis before recording talent.</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    className="border-[#c9d4ff] text-[#1f2c61] hover:bg-[#edf1ff]"
                    onClick={cycleSampleLine}
                  >
                    Load sample line
                  </Button>
                  <Button
                    type="button"
                    className="rounded-full bg-[#2d6bff] px-6 py-2 text-sm font-semibold text-white shadow-[0_18px_36px_rgba(45,107,255,0.28)] hover:brightness-105"
                    onClick={renderPreview}
                    disabled={isGenerating}
                  >
                    {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                    Generate preview
                  </Button>
                </div>
              </div>

              <textarea
                value={script}
                onChange={(event) => setScript(event.target.value)}
                className="mt-4 h-40 w-full resize-none rounded-2xl border border-[#cdd6ff] bg-[#f9fbff] px-4 py-4 text-sm leading-relaxed text-[#1c2554] outline-none focus:ring-2 focus:ring-[#2d6bff]/40"
                placeholder="Paste narration copy or spot script here..."
              />

              <div className="mt-6 grid gap-5 rounded-2xl border border-[#dfe4ff] bg-[#f8faff] p-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between text-sm text-[#1b2753]">
                      <span>Emotion curve</span>
                      <span className="text-xs text-[#5e6aa0]">{EMOTION_INTENSITY_LABELS[Math.min(EMOTION_INTENSITY_LABELS.length - 1, Math.floor(emotionIntensity * 3))]}</span>
                    </div>
                    <Slider
                      min={0.5}
                      max={2}
                      step={0.05}
                      value={[emotionIntensity]}
                      onValueChange={(value) => setEmotionIntensity(value[0] ?? emotionIntensity)}
                      className="mt-3 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#2d6bff]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-sm text-[#1b2753]">
                      <span>Speech pace</span>
                      <span className="text-xs text-[#5e6aa0]">{pace.toFixed(2)}x</span>
                    </div>
                    <Slider
                      min={0.6}
                      max={1.4}
                      step={0.05}
                      value={[pace]}
                      onValueChange={(value) => setPace(value[0] ?? pace)}
                      className="mt-3 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#5c7dff]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm text-[#1b2753]">
                    <span>Breathiness</span>
                    <span className="text-xs text-[#5e6aa0]">{Math.round(breathiness * 100)}%</span>
                  </div>
                  <Slider
                    min={0}
                    max={0.6}
                    step={0.02}
                    value={[breathiness]}
                    onValueChange={(value) => setBreathiness(value[0] ?? breathiness)}
                    className="mt-3 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#7a99ff]"
                  />
                </div>
              </div>

              <div className="mt-6">
                <h3 className="text-sm font-semibold uppercase tracking-[0.24em] text-[#6c78a0]">Tone presets</h3>
                <div className="mt-4 grid gap-3 md:grid-cols-4">
                  {PERFORMANCE_PRESETS.map((item) => {
                    const active = item.id === presetId
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPresetId(item.id)}
                        className={cn(
                          'relative overflow-hidden rounded-2xl border px-4 py-4 text-left text-xs transition',
                          active
                            ? 'border-[#2d6bff] bg-[#eef3ff] text-[#1b2259] shadow-[0_14px_24px_rgba(45,107,255,0.16)]'
                            : 'border-[#e1e6ff] bg-[#f8faff] text-[#59659b] hover:border-[#cdd4ff] hover:bg-white'
                        )}
                      >
                        <span
                          className="absolute inset-0 opacity-50"
                          style={{ background: `linear-gradient(135deg, ${item.waveformColor} 0%, #ffffff 90%)` }}
                        />
                        <span className="relative block text-sm font-semibold">{item.title}</span>
                        <span className="relative mt-2 block text-[0.7rem] text-[#1f2c61]/80">{item.description}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <div className="flex items-center justify-between text-sm text-[#1b2753]">
                <h3 className="text-lg font-semibold">Recent previews</h3>
                <span className="text-xs text-[#5d6796]">{queue.length || 'Idle'}</span>
              </div>

              {queue.length === 0 ? (
                <div className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-dashed border-[#cdd6ff] bg-[#f8faff] px-6 py-10 text-center text-sm text-[#59659b]">
                  <Sparkles className="h-6 w-6 text-[#2d6bff]" />
                  No previews yet. Generate a take to review emotion and pacing graphs.
                </div>
              ) : (
                <div className="mt-6 space-y-4">
                  {queue.map((item, index) => (
                    <div
                      key={item}
                      className={cn(
                        'flex flex-col gap-3 rounded-2xl border px-4 py-4 transition',
                        index === 0
                          ? 'border-[#2d6bff] bg-[#eff2ff] shadow-[0_18px_32px_rgba(45,107,255,0.18)]'
                          : 'border-[#e1e6ff] bg-white hover:border-[#cdd6ff]'
                      )}
                    >
                      <div className="flex items-center justify-between text-xs text-[#5e6aa0]">
                        <span>Preview {queue.length - index}</span>
                        <span>{new Date().toLocaleTimeString()}</span>
                      </div>
                      <img
                        src={randomWaveSeed(item)}
                        alt="Waveform preview"
                        className="h-24 w-full rounded-xl border border-[#d7defc] object-cover"
                      />
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#59659b]">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eef1ff] px-3 py-1">
                          <Mic2 className="h-3 w-3 text-[#2d6bff]" /> {preset.title}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eef1ff] px-3 py-1">
                          <Languages className="h-3 w-3 text-[#2d6bff]" /> {language}
                        </span>
                        <button type="button" className="inline-flex items-center gap-1 rounded-full bg-[#eef1ff] px-3 py-1 text-[#2d6bff]">
                          <ArrowUpRight className="h-3 w-3" /> Share
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <aside className="space-y-6">
            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-5 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <h3 className="text-lg font-semibold text-[#152055]">Language layers</h3>
              <p className="mt-2 text-sm text-[#5a6696]">Switch a take into a new language without rewriting timing marks.</p>
              <div className="mt-5 space-y-3 text-sm text-[#1d2750]">
                {LANG_OPTIONS.map((option) => {
                  const active = option === language
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setLanguage(option)}
                      className={cn(
                        'flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition',
                        active
                          ? 'border-[#2d6bff] bg-[#eef3ff] text-[#1b2259] shadow-[0_14px_24px_rgba(45,107,255,0.16)]'
                          : 'border-[#e0e6ff] bg-white text-[#4d5988] hover:border-[#cdd6ff] hover:bg-[#f7f9ff]'
                      )}
                    >
                      <span>{option}</span>
                      {active && <Mic2 className="h-4 w-4 text-[#2d6bff]" />}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-5 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <h3 className="text-lg font-semibold text-[#152055]">Session guidance</h3>
              <ul className="mt-4 space-y-3 text-sm text-[#516097]">
                <li className="rounded-2xl bg-[#f6f8ff] px-4 py-3">• Export coverage notes for live talent sessions.</li>
                <li className="rounded-2xl bg-[#f6f8ff] px-4 py-3">• Mix AI pre-reads with human takes to validate emotion arcs.</li>
                <li className="rounded-2xl bg-[#f6f8ff] px-4 py-3">• Flag pronunciation or timing risks for ADR with alerts.</li>
              </ul>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button type="button" variant="outline" className="border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]">
                  Export direction sheet
                </Button>
                <Button type="button" variant="ghost" className="text-[#2d6bff] hover:bg-[#eef2ff]">
                  Send to session
                </Button>
              </div>
              <div className="mt-4 rounded-2xl border border-[#ffe4e6] bg-[#fff1f2] px-4 py-3 text-xs text-[#b91c1c]">
                <AlertTriangle className="mr-2 inline h-4 w-4" /> Synthetic previews are placeholders. Always secure voice rights when publishing.
              </div>
            </div>
          </aside>
        </section>
      </div>
    </div>
  )
}
