'use client'

/* eslint-disable @next/next/no-img-element */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import {
  BadgeInfo,
  BookOpen,
  ChevronRight,
  Clapperboard,
  Copy,
  Download,
  Film,
  Layers,
  Loader2,
  Palette,
  Sparkles,
  Wand2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { cn } from '@/lib/utils'

type ShotMood = 'mystery' | 'uplift' | 'dramatic' | 'intimate'

type StoryBeat = {
  id: string
  title: string
  summary: string
  frameUrl: string
  duration: number
  cameraMove: string
  lighting: string
  notes: string
}

type GenerationPreset = {
  id: ShotMood
  title: string
  description: string
  gradient: string
  toneKeywords: string[]
}

const PRESETS: GenerationPreset[] = [
  {
    id: 'mystery',
    title: 'Mystery Thriller',
    description: 'Low key lighting, bold shadows, and heightened suspense cues.',
    gradient: 'linear-gradient(135deg, #1f2937 0%, #4b5563 50%, #9ca3af 100%)',
    toneKeywords: ['noir', 'shadow', 'lonely street', 'glare'],
  },
  {
    id: 'uplift',
    title: 'Uplift & Hope',
    description: 'Soft pastel diffusion, warm sun flares, hopeful silhouettes.',
    gradient: 'linear-gradient(135deg, #fcd34d 0%, #f472b6 60%, #60a5fa 100%)',
    toneKeywords: ['sunrise', 'breeze', 'smile', 'motion'],
  },
  {
    id: 'dramatic',
    title: 'Epic Dramatic',
    description: 'Wide cinematic scope, volumetric dust, intense gradients.',
    gradient: 'linear-gradient(135deg, #7c3aed 0%, #312e81 60%, #111827 100%)',
    toneKeywords: ['storm', 'ember', 'scale', 'sweeping crane'],
  },
  {
    id: 'intimate',
    title: 'Character Intimate',
    description: 'Close eye-level framing, shallow depth, micro-expression focus.',
    gradient: 'linear-gradient(135deg, #f9a8d4 0%, #fecdd3 50%, #fde68a 100%)',
    toneKeywords: ['glance', 'breath', 'soft focus', 'tears'],
  },
]

const SAMPLE_SCENES = [
  'INT. ABANDONED STATION – NIGHT\nA lone violinist plays as raindrops echo against the tiled walls.',
  'EXT. COASTAL CLIFF – GOLDEN HOUR\nTwo siblings argue at the cliff edge while waves crash below.',
  'INT. MAKESHIFT LAB – DAWN\nScreens flicker to life as the prototype AI gains consciousness.',
]

const randomFrame = (seedLabel: string) => {
  const seed = seedLabel.replace(/\s+/g, '-') + '-' + Math.floor(Math.random() * 10_000)
  return `https://picsum.photos/seed/${seed}/960/540`
}

export default function ScriptStoryboardPage() {
  const [script, setScript] = useState(
    'INT. GLASSHOUSE ATRIUM – EVENING\nRain cascades down the glass dome as LYRA, 28, confronts her mentor, DR. SERRA.\n\nLYRA\nYou built all of this, so why does it feel like it owns us?'
  )
  const [tonePreset, setTonePreset] = useState<ShotMood>('dramatic')
  const [sceneFocus, setSceneFocus] = useState<number>(3)
  const [transitionWeight, setTransitionWeight] = useState<number>(0.55)
  const [beatDuration, setBeatDuration] = useState<number>(6)
  const [storyBeats, setStoryBeats] = useState<StoryBeat[]>([])
  const [selectedBeatId, setSelectedBeatId] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  const selectedPreset = useMemo(
    () => PRESETS.find((preset) => preset.id === tonePreset) ?? PRESETS[0],
    [tonePreset]
  )

  const selectedBeat = useMemo(
    () => storyBeats.find((beat) => beat.id === selectedBeatId) ?? null,
    [storyBeats, selectedBeatId]
  )

  useEffect(() => {
    if (storyBeats.length > 0 && !selectedBeatId) {
      setSelectedBeatId(storyBeats[0].id)
    }
  }, [storyBeats, selectedBeatId])

  const shuffleSample = useCallback(() => {
    const next = SAMPLE_SCENES[Math.floor(Math.random() * SAMPLE_SCENES.length)]
    setScript(next)
  }, [])

  const synthesizeBeats = useCallback(() => {
    if (!script.trim()) {
      setError('Provide scene direction or import a script snippet first.')
      return
    }

    setError(null)
    setIsGenerating(true)

    const preset = PRESETS.find((item) => item.id === tonePreset) ?? PRESETS[0]
    const now = Date.now()
    const sentences = script
      .split(/\n+/)
      .map((part) => part.trim())
      .filter(Boolean)

    const coreBeats = sentences.slice(0, sceneFocus).map((line, index) => {
      const id = `${now}-${index}`
      return {
        id,
        title: `Beat ${index + 1}`,
        summary: line.length > 120 ? `${line.slice(0, 117)}…` : line,
        frameUrl: randomFrame(`${tonePreset}-${index}`),
        duration: beatDuration + index,
        cameraMove:
          tonePreset === 'intimate'
            ? '50mm track in'
            : tonePreset === 'dramatic'
              ? 'Wide crane sweep'
              : tonePreset === 'uplift'
                ? 'Gimbal glide'
                : 'Slow dolly with parallax',
        lighting:
          tonePreset === 'mystery'
            ? 'Practical neon with hard edge key'
            : tonePreset === 'uplift'
              ? 'Golden rim light and soft bounce'
              : tonePreset === 'dramatic'
                ? 'Backlit haze with volumetric beams'
                : 'Window softbox with warm fill',
        notes: `Transitions weighted at ${(transitionWeight * 100).toFixed(0)}%. Keywords: ${preset.toneKeywords
          .slice(0, 3)
          .join(', ')}.`,
      }
    })

    setTimeout(() => {
      setStoryBeats(coreBeats)
      setSelectedBeatId(coreBeats[0]?.id ?? null)
      setIsGenerating(false)
    }, 1000)
  }, [beatDuration, sceneFocus, script, tonePreset, transitionWeight])

  const handleCopyScript = useCallback(() => {
    navigator.clipboard
      .writeText(script)
      .catch(() => setError('Unable to copy script. Try manual copy.'))
  }, [script])

  return (
    <div className="min-h-screen bg-[#f5f7ff] px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-8">
        <header className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-8 shadow-[0_24px_48px_rgba(45,107,255,0.1)]">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#e7edff] px-3 py-1 text-xs font-semibold text-[#2d6bff]">
                <Clapperboard className="h-4 w-4" />
                Script to Storyboards
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-[#152055] sm:text-4xl">
                Translate script beats into cinematic boards and shot directions
              </h1>
              <p className="text-sm leading-relaxed text-[#4f5d8f]">
                Paste dialogue or scene descriptions and let ClipNarrate map key beats, dynamic camera moves, and lighting cues.
                Use the generated frames to jumpstart storyboard conversations.
              </p>
              <div className="flex flex-wrap gap-3 text-sm text-[#4f5d8f]">
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Sparkles className="h-4 w-4 text-[#2d6bff]" /> Beat analysis & camera moves
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Palette className="h-4 w-4 text-[#2d6bff]" /> Tone aligned lighting notes
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Layers className="h-4 w-4 text-[#2d6bff]" /> {sceneFocus} beats per pass
                </span>
              </div>
            </div>

            <div className="grid w-full max-w-sm gap-4 rounded-2xl border border-[#2d6bff]/15 bg-gradient-to-br from-white to-[#f5f8ff] p-5 text-sm text-[#1c2451]">
              <div className="flex items-center justify-between">
                <span>Draft storyboards</span>
                <span className="text-lg font-semibold text-[#2d6bff]">{storyBeats.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Average beat length</span>
                <span className="text-lg font-semibold">{storyBeats.length ? beatDuration : '—'} sec</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Active tone preset</span>
                <span className="text-lg font-semibold">{selectedPreset.title}</span>
              </div>
              <p className="text-xs text-[#6572a0]">
                Export these boards to PDF or bring them directly into the ClipNarrate animatic timeline.
              </p>
            </div>
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-6">
            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-[#152055]">Scene text</h2>
                  <p className="text-sm text-[#5a6696]">Drop in dialogue or stage direction to storyboard.</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    className="border-[#c9d4ff] text-[#1f2c61] hover:bg-[#edf1ff]"
                    onClick={shuffleSample}
                  >
                    Load sample scene
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="border-[#c9d4ff] text-[#1f2c61] hover:bg-[#edf1ff]"
                    onClick={handleCopyScript}
                  >
                    <Copy className="mr-2 h-4 w-4" /> Copy script
                  </Button>
                </div>
              </div>

              <textarea
                value={script}
                onChange={(event) => setScript(event.target.value)}
                className="mt-4 h-48 w-full resize-none rounded-2xl border border-[#cdd6ff] bg-[#f8faff] px-4 py-4 text-sm leading-relaxed text-[#1c2554] outline-none focus:ring-2 focus:ring-[#2d6bff]/40"
                placeholder="INT. LOCATION – TIME\nDescribe the scene action, tone, and important character beats..."
              />

              {error && <p className="mt-2 text-sm font-semibold text-[#d8475f]">{error}</p>}

              <div className="mt-6 grid gap-5 rounded-2xl border border-[#dfe4ff] bg-[#f8faff] p-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between text-sm text-[#1b2753]">
                      <span>Beats per pass</span>
                      <span className="text-xs text-[#5e6aa0]">{sceneFocus}</span>
                    </div>
                    <Slider
                      min={2}
                      max={8}
                      step={1}
                      value={[sceneFocus]}
                      onValueChange={(value) => setSceneFocus(value[0] ?? sceneFocus)}
                      className="mt-3 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#2d6bff]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-sm text-[#1b2753]">
                      <span>Beat duration</span>
                      <span className="text-xs text-[#5e6aa0]">{beatDuration} sec</span>
                    </div>
                    <Slider
                      min={4}
                      max={12}
                      step={1}
                      value={[beatDuration]}
                      onValueChange={(value) => setBeatDuration(value[0] ?? beatDuration)}
                      className="mt-3 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#5c7dff]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm text-[#1b2753]">
                    <span>Transition energy</span>
                    <span className="text-xs text-[#5e6aa0]">{Math.round(transitionWeight * 100)}%</span>
                  </div>
                  <Slider
                    min={0}
                    max={1}
                    step={0.05}
                    value={[transitionWeight]}
                    onValueChange={(value) => setTransitionWeight(value[0] ?? transitionWeight)}
                    className="mt-3 [&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#7a99ff]"
                  />
                </div>
              </div>

              <div className="mt-6">
                <h3 className="text-sm font-semibold uppercase tracking-[0.24em] text-[#6c78a0]">Tone presets</h3>
                <div className="mt-4 grid gap-3 md:grid-cols-4">
                  {PRESETS.map((preset) => {
                    const active = preset.id === tonePreset
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setTonePreset(preset.id)}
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

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <Button
                  type="button"
                  onClick={synthesizeBeats}
                  disabled={isGenerating}
                  className="inline-flex items-center gap-2 rounded-full bg-[#2d6bff] px-6 py-2 text-sm font-semibold text-white shadow-[0_18px_36px_rgba(45,107,255,0.28)] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                  Generate boards
                </Button>
                <p className="text-xs text-[#5a6696]">
                  Each pass maps tone keywords, framing notes, and placeholder frames for instant visual alignment.
                </p>
              </div>
            </div>

            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <div className="flex items-center justify-between text-sm text-[#1b2753]">
                <h3 className="text-lg font-semibold">Storyboard beats</h3>
                <span className="text-xs text-[#5d6796]">Newest first</span>
              </div>

              {storyBeats.length === 0 ? (
                <div className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-dashed border-[#cdd6ff] bg-[#f8faff] px-6 py-10 text-center text-sm text-[#59659b]">
                  <Sparkles className="h-6 w-6 text-[#2d6bff]" />
                  No boards yet. Generate a pass to see beat breakdowns and frames.
                </div>
              ) : (
                <div className="mt-6 grid gap-4">
                  {storyBeats.map((beat) => {
                    const active = beat.id === selectedBeatId
                    return (
                      <div
                        key={beat.id}
                        className={cn(
                          'grid gap-4 rounded-2xl border px-4 py-4 transition md:grid-cols-[220px_minmax(0,1fr)]',
                          active
                            ? 'border-[#2d6bff] bg-[#f1f4ff] shadow-[0_18px_32px_rgba(45,107,255,0.18)]'
                            : 'border-[#e1e6ff] bg-white hover:border-[#cdd6ff]'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedBeatId(beat.id)}
                          className="group relative overflow-hidden rounded-xl"
                        >
                          <img
                            src={beat.frameUrl}
                            alt="Storyboard frame"
                            className="h-full w-full object-cover transition group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
                          <div className="absolute bottom-3 left-3 flex items-center gap-2 text-xs font-semibold text-white">
                            <Film className="h-4 w-4" /> {beat.duration}s
                          </div>
                          <div className="absolute top-3 right-3 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#1d2d68]">
                            {beat.title}
                          </div>
                        </button>

                        <div className="flex flex-col justify-between gap-4">
                          <div className="space-y-3 text-sm text-[#1c2554]">
                            <h4 className="text-sm font-semibold text-[#1c2554]">{beat.title}</h4>
                            <p className="text-sm leading-relaxed text-[#34406f]">{beat.summary}</p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5f6da3]">
                              <span className="rounded-full bg-[#eef2ff] px-3 py-1 font-semibold text-[#1d2d68]">
                                {beat.cameraMove}
                              </span>
                              <span>{beat.lighting}</span>
                              <span>•</span>
                              <span>{beat.notes}</span>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-3">
                            <Button
                              type="button"
                              variant="outline"
                              className="border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]"
                              onClick={() => setSelectedBeatId(beat.id)}
                            >
                              Focus
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              className="text-[#2d6bff] hover:bg-[#eef2ff]"
                              onClick={() => setSelectedBeatId(beat.id)}
                            >
                              Open details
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
              <h3 className="text-lg font-semibold text-[#152055]">Selected beat preview</h3>
              <p className="mt-2 text-sm text-[#5a6696]">Fine-tune shot direction before exporting boards.</p>

              {selectedBeat ? (
                <div className="mt-5 space-y-4">
                  <img
                    src={selectedBeat.frameUrl}
                    alt="Selected storyboard frame"
                    className="w-full rounded-2xl border border-[#d7defc] object-cover"
                  />
                  <div className="rounded-2xl bg-[#f4f6ff] px-4 py-4 text-sm text-[#1d2750]">
                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.22em] text-[#66729d]">
                      Beat details
                      <span>{selectedBeat.duration}s</span>
                    </div>
                    <p className="mt-3 leading-relaxed text-[#354070]">{selectedBeat.summary}</p>
                    <div className="mt-3 space-y-2 text-xs text-[#5f6da3]">
                      <div className="flex items-center gap-2">
                        <BadgeInfo className="h-4 w-4 text-[#2d6bff]" />
                        <span>{selectedBeat.cameraMove}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Palette className="h-4 w-4 text-[#2d6bff]" />
                        <span>{selectedBeat.lighting}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-[#2d6bff]" />
                        <span>{selectedBeat.notes}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border border-dashed border-[#cdd6ff] bg-[#f8faff] px-4 py-10 text-center text-sm text-[#5f6da3]">
                  Generate and select a beat to preview.
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-[#dfe4ff] bg-white px-5 py-6 shadow-[0_18px_36px_rgba(21,32,85,0.08)]">
              <h3 className="text-lg font-semibold text-[#152055]">Export & delivery</h3>
              <ul className="mt-4 space-y-3 text-sm text-[#516097]">
                <li className="rounded-2xl bg-[#f6f8ff] px-4 py-3">• Download frame stills as a storyboard PDF.</li>
                <li className="rounded-2xl bg-[#f6f8ff] px-4 py-3">• Send beats to animatic timeline with shot metadata.</li>
                <li className="rounded-2xl bg-[#f6f8ff] px-4 py-3">• Share with collaborators via ClipNarrate boards cloud.</li>
              </ul>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button type="button" variant="outline" className="border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]">
                  <Download className="mr-2 h-4 w-4" /> Export PDF
                </Button>
                <Button type="button" variant="ghost" className="text-[#2d6bff] hover:bg-[#eef2ff]">
                  Send to timeline
                </Button>
              </div>
            </div>
          </aside>
        </section>
      </div>
    </div>
  )
}
