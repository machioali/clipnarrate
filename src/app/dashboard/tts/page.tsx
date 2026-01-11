'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { cn } from '@/lib/utils'
import { type LucideIcon, Megaphone, Download, Loader2, Mic, ArrowUp, Upload, Sparkles, Pause, Waves, Volume2, Quote, Languages, Smile, Flame, Moon, Briefcase, AlarmClock, ChevronRight, X, Star, RefreshCw, Bookmark, MoreHorizontal, AlertTriangle, Play } from 'lucide-react'

type VoiceProvider = 'elevenlabs' | 'openai' | 'google' | 'placeholder'

type VoiceProfile = {
  id: string
  label: string
  provider: VoiceProvider
  description: string
  tags: string[]
  accent: string
  tone: string
  icon: LucideIcon
  useCase: string
  gradient: string
  accentColor: string
  elevenVoiceId?: string
  openaiVoiceId?: string
  sampleUrl?: string
}

type ElevenLabsVoiceSample = {
  sample_id: string
  file_path?: string
  sample_url?: string
  preview_url?: string
  sample_text?: string
}

type ElevenLabsVoice = {
  voice_id: string
  name: string
  description?: string
  labels?: Record<string, string>
  samples?: ElevenLabsVoiceSample[]
  category?: string
  language?: string
  preview_url?: string
}

type MiniMaxVoice = {
  voice_id: string
  name: string
  description?: string
  category?: string
  language?: string
  tags?: string[]
}

type OpenAIVoice = {
  voice_id: string
  name: string
  description?: string
  category?: string
  language?: string
  tags?: string[]
}

const CatalogVoiceRow: React.FC<{
  profile: VoiceProfile
  active: boolean
  onSelect: () => void
  providerLabel: string
  onPreview?: () => void
  previewLoading?: string | null
}> = ({ profile, active, onSelect, providerLabel, onPreview, previewLoading }) => (
  <div
    className={cn(
      'group flex items-center justify-between gap-4 rounded-2xl border border-border/50 bg-card/90 px-5 py-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md cursor-pointer',
      active ? 'border-primary bg-primary/5' : ''
    )}
    onClick={onSelect}
  >
    <div className="flex items-center gap-4">
      <div className="relative flex h-11 w-11 items-center justify-center">
        <span
          className="absolute inset-0 rounded-xl bg-gradient-to-br opacity-90"
          style={{ backgroundImage: profile.gradient }}
        />
        <span className="absolute inset-0 rounded-xl border border-white/50 shadow-[0_10px_22px_rgba(32,48,120,0.2)]" />
        <profile.icon className="relative h-5 w-5 text-white drop-shadow" />
        {onPreview && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              if (previewLoading !== profile.id) {
                onPreview()
              }
            }}
            disabled={previewLoading === profile.id}
            className={cn(
              'absolute inset-0 flex items-center justify-center rounded-xl bg-black/60 opacity-0 transition-opacity group-hover:opacity-100',
              previewLoading === profile.id && 'opacity-100'
            )}
            aria-label="Preview voice"
          >
            {previewLoading === profile.id ? (
              <div className="relative h-5 w-5">
                <div className="absolute inset-0 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              </div>
            ) : (
              <Play className="h-5 w-5 text-white" />
            )}
          </button>
        )}
      </div>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h4 className="text-sm font-semibold text-foreground">{profile.label}</h4>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[0.58rem] font-semibold uppercase tracking-[0.28em] text-muted-foreground">{profile.tags[0]}</span>
          {profile.provider === 'elevenlabs' && (
            <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[0.5rem] font-bold uppercase tracking-[0.2em] text-purple-700">PREMIUM</span>
          )}
          {profile.provider === 'openai' && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[0.5rem] font-bold uppercase tracking-[0.2em] text-amber-700">PREMIUM</span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{profile.description}</p>
        <div className="flex flex-wrap items-center gap-2 text-[0.62rem] uppercase tracking-[0.22em] text-muted-foreground/70">
          <span>{profile.accent}</span>
          <span className="text-border">•</span>
          <span>{providerLabel}</span>
        </div>
      </div>
    </div>
    <div className="flex items-center gap-1.5">
      <div className="hidden items-center gap-1.5 text-[0.58rem] uppercase tracking-[0.28em] text-[#8b96c1] md:flex">
        <span>+4</span>
        <span>Styles</span>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onSelect()
        }}
        className={cn('inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[0.65rem] font-semibold uppercase tracking-[0.3em] transition', active ? 'bg-primary text-primary-foreground shadow-md' : 'bg-primary/90 text-primary-foreground hover:bg-primary')}
      >
        <RefreshCw className="h-3.5 w-3.5" /> Use
      </button>
      <button
        type="button"
        className="hidden h-8 w-8 items-center justify-center rounded-full border border-border/50 text-muted-foreground transition hover:border-primary hover:text-primary sm:inline-flex"
        aria-label="Bookmark voice"
      >
        <Bookmark className="h-4 w-4" />
      </button>
      <button
        type="button"
        className="hidden h-8 w-8 items-center justify-center rounded-full border border-border/50 text-muted-foreground transition hover:border-primary hover:text-primary lg:inline-flex"
        aria-label="More options"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
    </div>
  </div>
)

type EmotionPreset = {
  id: string
  label: string
  tone: string
  icon: LucideIcon
}

interface ParameterControlProps {
  label: string
  description: string
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  step: number
  suffix?: string
  presets?: number[]
}

const ParameterControl: React.FC<ParameterControlProps> = ({
  label,
  description,
  value,
  onChange,
  min,
  max,
  step,
  suffix = '',
  presets = [],
}) => (
  <div className="rounded-2xl border border-border/50 bg-card p-5 shadow-sm">
    <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.24em] text-muted-foreground">
      <span>{label}</span>
      <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">
        {step < 1 ? value.toFixed(2) : value.toFixed(1)}{suffix}
      </span>
    </div>
    <p className="mt-1 text-sm text-muted-foreground/80">{description}</p>
    <div className="mt-4">
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={(vals) => onChange(vals[0] ?? min)}
        className="relative w-full"
      />
    </div>
    {presets.length > 0 ? (
      <div className="mt-4 flex flex-wrap gap-2">
        {presets.map((preset) => (
          <button
            key={`${label}-preset-${preset}`}
            type="button"
            onClick={() => onChange(preset)}
            className={cn(
              'rounded-full border border-border/50 px-3 py-1 text-xs font-medium text-muted-foreground transition hover:border-primary hover:text-primary',
              Math.abs(preset - value) < 0.01 ? 'bg-secondary text-primary shadow-sm' : ''
            )}
          >
            {step < 1 ? preset.toFixed(2) : preset.toFixed(1)}{suffix}
          </button>
        ))}
      </div>
    ) : null}
  </div>
)

export default function TTSPage() {
  const [text, setText] = useState('Hello from ClipNarrate. This is a sample of our Text to Speech service.')
  const [voice, setVoice] = useState('calm-female')
  const [rate, setRate] = useState(1)
  const [pitch, setPitch] = useState(0)
  const [format, setFormat] = useState<'mp3' | 'wav' | 'm4a'>('mp3')
  const [provider, setProvider] = useState<VoiceProvider>('elevenlabs')
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string>('Idle')
  const [history, setHistory] = useState<Array<{ id: string; createdAt: number; voice: string; url: string; format: string; provider: string }>>([])
  const [assistInput, setAssistInput] = useState('')
  const [assistLoading, setAssistLoading] = useState(false)
  const [assistOutput, setAssistOutput] = useState('')
  const [chipReference, setChipReference] = useState<boolean>(false)
  const [chipEnhance, setChipEnhance] = useState<boolean>(false)
  const [referenceText, setReferenceText] = useState('')
  const [referenceFileName, setReferenceFileName] = useState('')
  const referenceInputRef = useRef<HTMLInputElement | null>(null)
  const [voiceCatalogOpen, setVoiceCatalogOpen] = useState(false)
  const [elevenVoices, setElevenVoices] = useState<ElevenLabsVoice[]>([])
  const [openaiVoices, setOpenaiVoices] = useState<OpenAIVoice[]>([])
  const [voicesLoading, setVoicesLoading] = useState(false)
  const [voicesError, setVoicesError] = useState<string | null>(null)
  const [previewAudio, setPreviewAudio] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState<string | null>(null)

  const [activeView, setActiveView] = useState<'studio' | 'history'>('studio')

  const scriptTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const [styleNotes, setStyleNotes] = useState('')
  const [selectedEmotions, setSelectedEmotions] = useState<string[]>([])
  const [emotionIntensity, setEmotionIntensity] = useState<Record<string, number>>({})
  const [selectionLength, setSelectionLength] = useState(0)

  const updateSelectionMetrics = useCallback(() => {
    const textarea = scriptTextareaRef.current
    if (!textarea) {
      setSelectionLength(0)
      return
    }
    const { selectionStart, selectionEnd } = textarea
    setSelectionLength(Math.max(0, selectionEnd - selectionStart))
  }, [])

  const staticVoiceProfiles = useMemo<VoiceProfile[]>(() => ([
    {
      id: 'calm-female',
      label: 'Aurora',
      provider: 'elevenlabs',
      description: 'Warm cinematic narration ideal for storytelling and ads.',
      tags: ['Warm', 'Narration', 'Premium'],
      accent: 'American',
      tone: 'Calm',
      icon: Moon,
      useCase: 'Product launches, documentaries',
      gradient: 'linear-gradient(135deg, #5670ff 0%, #6f8bff 45%, #ffe6ff 115%)',
      accentColor: '#4a6cff',
      elevenVoiceId: '21m00Tcm4TlvDq8ikWAM',
    },
    {
      id: 'energetic-male',
      label: 'Pulse',
      provider: 'openai',
      description: 'Energetic voice with crisp delivery perfect for product launches.',
      tags: ['Energetic', 'Launch', 'High-Impact'],
      accent: 'Global',
      tone: 'Dynamic',
      icon: Flame,
      useCase: 'Ads, livestream stingers',
      gradient: 'linear-gradient(135deg, #ff6a88 0%, #ff99ac 45%, #ffeedd 115%)',
      accentColor: '#ff6a88',
      elevenVoiceId: 'AZnzlk1XvdvUeBnXmlld',
    },
    {
      id: 'deep-narrator',
      label: 'Atlas',
      provider: 'google',
      description: 'Rich baritone suited for documentaries and trailers.',
      tags: ['Documentary', 'Baritone'],
      accent: 'British',
      tone: 'Gravitas',
      icon: Briefcase,
      useCase: 'Trailers, explainers',
      gradient: 'linear-gradient(135deg, #2f3a68 0%, #44538f 50%, #b9c4ff 120%)',
      accentColor: '#2f3a68',
      elevenVoiceId: 'EXAVITQu4vr4xnSDxMaL',
    },
    {
      id: 'friendly',
      label: 'Willow',
      provider: 'placeholder',
      description: 'Approachable conversational tone for guides and onboarding.',
      tags: ['Conversational', 'Friendly'],
      accent: 'Australian',
      tone: 'Friendly',
      icon: Smile,
      useCase: 'Onboarding flows, support videos',
      gradient: 'linear-gradient(135deg, #5ecbff 0%, #86e1ff 45%, #f2fbff 120%)',
      accentColor: '#36b7e5',
      elevenVoiceId: 'ErXwobaYiN019PkySvjV',
    },
  ]), [])

  // Derived ElevenLabs profiles with gradients
  const elevenVoiceProfiles = useMemo<VoiceProfile[]>(() => {
    if (!elevenVoices.length) return []

    const gradientPalette = [
      'linear-gradient(135deg, #5670ff 0%, #86a3ff 100%)',
      'linear-gradient(135deg, #ff8b64 0%, #ffc37c 100%)',
      'linear-gradient(135deg, #5ecbff 0%, #85f3ff 100%)',
      'linear-gradient(135deg, #a161ff 0%, #f4a8ff 100%)',
      'linear-gradient(135deg, #58e1a3 0%, #9ff7d0 100%)',
      'linear-gradient(135deg, #f05a7e 0%, #ff9fb8 100%)',
    ]

    return elevenVoices.map((voiceData, index) => {
      const gradient = gradientPalette[index % gradientPalette.length]
      const tone = voiceData.labels?.tone || voiceData.category || 'Signature'
      const accent = voiceData.labels?.accent || voiceData.language || 'Multilingual'
      return {
        id: voiceData.voice_id,
        label: voiceData.name,
        provider: 'elevenlabs' as VoiceProvider,
        description: voiceData.description || 'Premium voice from ElevenLabs library.',
        tags: [tone, voiceData.labels?.use_case || 'Narration'],
        accent,
        tone,
        icon: Waves,
        useCase: voiceData.labels?.style || 'Voiceover',
        gradient,
        accentColor: '#4a6cff',
        elevenVoiceId: voiceData.voice_id,
      }
    })
  }, [elevenVoices])

  // Derived MiniMax profiles with gradients
  const openaiVoiceProfiles = useMemo<VoiceProfile[]>(() => {
    if (!openaiVoices.length) return []

    const gradientPalette = [
      'linear-gradient(135deg, #10b981 0%, #34d399 100%)',
      'linear-gradient(135deg, #3b82f6 0%, #60a5fa 100%)',
      'linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)',
      'linear-gradient(135deg, #8b5cf6 0%, #a78bfa 100%)',
      'linear-gradient(135deg, #ef4444 0%, #f87171 100%)',
      'linear-gradient(135deg, #14b8a6 0%, #2dd4bf 100%)',
    ]

    return openaiVoices.map((voiceData, index) => {
      const gradient = gradientPalette[index % gradientPalette.length]
      const category = voiceData.category || 'Neutral'
      const language = voiceData.language || 'English'
      return {
        id: voiceData.voice_id,
        label: voiceData.name,
        provider: 'openai' as VoiceProvider,
        description: voiceData.description || 'OpenAI TTS voice',
        category,
        tags: voiceData.tags || ['English', 'AI'],
        accent: language,
        tone: category,
        icon: Waves,
        useCase: 'Content creation',
        gradient,
        accentColor: '#10b981',
        openaiVoiceId: voiceData.voice_id,
      }
    })
  }, [openaiVoices])


  const featuredVoices = useMemo(() => {
    // Only show ElevenLabs voices in featured section
    return elevenVoiceProfiles.slice(0, 3)
  }, [elevenVoiceProfiles])

  const voiceProfiles = useMemo(() => {
    // Combine ElevenLabs and OpenAI voices
    return [...elevenVoiceProfiles, ...openaiVoiceProfiles]
  }, [elevenVoiceProfiles, openaiVoiceProfiles])

  const voiceCategories = useMemo(() => {
    const map = new Map<string, VoiceProfile[]>()
    voiceProfiles.forEach((profile) => {
      const key = profile.tags[0] ?? 'Signature'
      const next = map.get(key) ?? []
      next.push(profile)
      map.set(key, next)
    })
    return Array.from(map.entries()).map(([title, items]) => ({
      title,
      items: items.sort((a, b) => a.label.localeCompare(b.label)),
    }))
  }, [voiceProfiles])

  const handleVoiceSelect = useCallback((voiceId: string) => {
    setVoice(voiceId)
    const selected = voiceProfiles.find((profile) => profile.id === voiceId)
    if (selected?.provider) {
      setProvider(selected.provider)
      try { localStorage.setItem('tts_provider', selected.provider) } catch { }
    }
    setVoiceCatalogOpen(false)
  }, [voiceProfiles])

  const handleVoicePreview = useCallback(async (voiceId: string) => {
    if (previewLoading === voiceId) return

    setPreviewLoading(voiceId)
    setPreviewAudio(null)
    const selectedProfile = voiceProfiles.find((profile) => profile.id === voiceId)
    const voiceProvider = selectedProfile?.provider || 'elevenlabs'

    try {

      if (selectedProfile?.sampleUrl) {
        const sampleAudio = selectedProfile.sampleUrl
        setPreviewAudio(sampleAudio)
        const audio = new Audio(sampleAudio)
        audio.play().catch(console.error)
        return
      }

      // First try to find a built-in sample from ElevenLabs
      const voice = elevenVoices.find(v => v.voice_id === voiceId)
      if (voice?.samples && voice.samples.length > 0) {
        const sampleWithUrl = voice.samples.find(sample => sample.file_path || sample.preview_url || sample.sample_url)
        const sampleUrl = sampleWithUrl?.file_path || sampleWithUrl?.preview_url || sampleWithUrl?.sample_url
        if (sampleUrl) {
          setPreviewAudio(sampleUrl)
          const audio = new Audio(sampleUrl)
          audio.play().catch(console.error)
          return
        }
      }

      if (voice?.preview_url) {
        setPreviewAudio(voice.preview_url)
        const audio = new Audio(voice.preview_url)
        audio.play().catch(console.error)
        return
      }

      // Determine provider for this voice
      // If it's an OpenAI voice, use the main TTS API with short text
      if (voiceProvider === 'openai') {
        const openaiVoiceId = selectedProfile?.openaiVoiceId || voiceId
        const res = await fetch('/api/openai/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: 'Hi! I\'m OpenAI.',
            voice: openaiVoiceId,
            format: 'mp3',
          }),
        })

        if (!res.ok) {
          const errorText = await res.text()
          console.error('OpenAI preview error:', errorText)
          throw new Error(`Failed to generate OpenAI preview: ${errorText}`)
        }
        const data = await res.json()
        if (!data?.url) throw new Error('Missing audio URL from OpenAI preview')

        const audio = new Audio(data.url)
        audio.play().catch(console.error)
        return
      }

      // Fallback: generate a short preview for other providers
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'Hi there!',
          voiceId,
          provider: voiceProvider,
          format: 'mp3',
          rate: 1,
          pitch: 0,
        }),
      })

      if (!res.ok) throw new Error(await res.text())
      const data = await res.json()
      if (!data?.url) throw new Error('Missing audio url from API')

      setPreviewAudio(data.url)

      // Auto-play the preview
      const audio = new Audio(data.url)
      audio.play().catch(console.error)
    } catch (e: any) {
      console.error('Preview failed:', e)
    } finally {
      setPreviewLoading(null)
    }
  }, [previewLoading, elevenVoices, voiceProfiles])

  const providerOptions = useMemo(() => {
    const baseOptions = [
      { id: 'elevenlabs' as VoiceProvider, label: 'ElevenLabs', description: 'Free tier (5,000 chars) + premium voices.' },
      { id: 'openai' as VoiceProvider, label: 'OpenAI Audio', description: 'High-quality TTS (PAID - requires credits).' },
      { id: 'google' as VoiceProvider, label: 'Google WaveNet', description: 'Consistent performance with multilingual support.' },
      { id: 'placeholder' as VoiceProvider, label: 'ClipNarrate Studio', description: 'Experimental voices in private beta.' },
    ]


    return baseOptions
  }, [])

  const emotionPresets = useMemo<EmotionPreset[]>(() => ([
    { id: 'happy', label: 'Happy', tone: 'Bright & uplifting', icon: Smile },
    { id: 'dramatic', label: 'Dramatic', tone: 'High-intensity narrative arcs', icon: Flame },
    { id: 'calm', label: 'Calm', tone: 'Gentle, measured pacing', icon: Moon },
    { id: 'professional', label: 'Professional', tone: 'Polished corporate delivery', icon: Briefcase },
    { id: 'urgent', label: 'Urgent', tone: 'Immediate call-to-action', icon: AlarmClock },
  ]), [])

  const toolbarActions = useMemo(() => ([
    { id: 'pause', label: 'Add pause', icon: Pause },
    { id: 'emphasis', label: 'Emphasis', icon: Quote },
    { id: 'pronounce', label: 'Pronunciation', icon: Languages },
    { id: 'mood', label: 'Mood cue', icon: Sparkles },
    { id: 'punctuate', label: 'Fix punctuation', icon: AlertTriangle },
  ]), [])

  const formatOptions: Array<'mp3' | 'wav' | 'm4a'> = ['mp3', 'wav', 'm4a']

  const activeVoice = useMemo(() => voiceProfiles.find((profile) => profile.id === voice), [voice, voiceProfiles])

  useEffect(() => {
    const hasElevenVoices = elevenVoices.length > 0 || voicesLoading
    const hasOpenAIVoices = openaiVoices.length > 0 || voicesLoading
    if (hasElevenVoices && hasOpenAIVoices) return

    const loadVoices = async () => {
      setVoicesLoading(true)
      setVoicesError(null)

      try {
        // Load ElevenLabs voices
        if (elevenVoices.length === 0) {
          try {
            const res = await fetch('/api/elevenlabs/voices')
            if (!res.ok) throw new Error(await res.text())
            const data = await res.json()
            if (Array.isArray(data.voices)) {
              setElevenVoices(data.voices)
            } else {
              throw new Error('Unexpected response')
            }
          } catch (error: any) {
            console.error('Failed to load ElevenLabs voices:', error)
          }
        }

        // Load OpenAI voices
        if (openaiVoices.length === 0) {
          try {
            const res = await fetch('/api/openai/voices')
            if (!res.ok) throw new Error(await res.text())
            const data = await res.json()
            if (Array.isArray(data.voices)) {
              setOpenaiVoices(data.voices)
            } else {
              throw new Error('Unexpected response')
            }
          } catch (error: any) {
            console.error('Failed to load OpenAI voices:', error)
          }
        }

      } catch (error: any) {
        setVoicesError(error?.message || 'Unable to load voices')
      } finally {
        setVoicesLoading(false)
      }
    }

    loadVoices()
  }, [elevenVoices.length, openaiVoices.length, voicesLoading])

  const characterCount = text.length
  const wordCount = text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0

  const handleToolbarAction = useCallback(async (actionId: string) => {
    if (!scriptTextareaRef.current) return
    const textarea = scriptTextareaRef.current
    const { selectionStart, selectionEnd } = textarea
    const before = text.slice(0, selectionStart)
    const selected = text.slice(selectionStart, selectionEnd)
    const after = text.slice(selectionEnd)

    // AI-powered punctuation fixing
    if (actionId === 'punctuate') {
      const target = selected || text
      if (!target.trim()) return

      try {
        const prompt = `You are a professional copy editor. Fix punctuation, capitalization, and basic grammar in the following script while keeping phrasing and timing markers (like <#0.5s> or [pause ...]) intact.\n\nReturn ONLY the corrected script text, with no explanations or commentary. Do NOT repeat the original text verbatim if it is already correct; only return your best corrected version.\n\nSCRIPT:\n${target}`

        const res = await fetch('/api/assist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, context: text, provider: assistantProvider }),
        })

        if (!res.ok) throw new Error(await res.text())
        const data = await res.json()
        const fixed = String(data?.text || '').trim()
        if (!fixed) return

        const next = selected ? `${before}${fixed}${after}` : fixed
        setText(next)
        requestAnimationFrame(() => {
          textarea.focus()
          if (selected) {
            const start = selectionStart
            const end = selectionStart + fixed.length
            textarea.setSelectionRange(start, end)
          } else {
            const pos = next.length
            textarea.setSelectionRange(pos, pos)
          }
          updateSelectionMetrics()
        })
      } catch (e) {
        console.error('Punctuation fix failed:', e)
      }

      return
    }

    let insertion = ''
    switch (actionId) {
      case 'pause':
        insertion = '[pause duration="1.5s"]'
        break
      case 'emphasis':
        insertion = selected ? `[emphasis]${selected}[/emphasis]` : '[emphasis][/emphasis]'
        break
      case 'pronounce':
        insertion = '[pronounce word="ClipNarrate" ipa="klɪp nəˈreɪt"]'
        break
      case 'mood':
        insertion = '[mood tone="uplifting"]'
        break
      default:
        insertion = ''
    }

    const next = `${before}${insertion}${actionId === 'emphasis' && selected ? '' : selected}${after}`
    setText(next)
    requestAnimationFrame(() => {
      const cursorPosition = selectionStart + insertion.length
      textarea.focus()
      textarea.setSelectionRange(cursorPosition, cursorPosition)
      updateSelectionMetrics()
    })
  }, [text, updateSelectionMetrics])

  const toggleEmotion = useCallback((emotionId: string) => {
    setSelectedEmotions((prev) => {
      if (prev.includes(emotionId)) {
        const removed = prev.filter((id) => id !== emotionId)
        setEmotionIntensity((prevIntensity) => {
          const { [emotionId]: _removed, ...rest } = prevIntensity
          return rest
        })
        return removed
      }
      return [...prev, emotionId]
    })
  }, [])

  const updateEmotionIntensity = useCallback((emotionId: string, value: number) => {
    setEmotionIntensity((prev) => ({ ...prev, [emotionId]: value }))
  }, [])

  const resetPanel = useCallback(() => {
    setVoice('calm-female')
    setProvider('elevenlabs')
    setFormat('mp3')
    setRate(1)
    setPitch(0)
    setStyleNotes('')
    setSelectedEmotions([])
    setEmotionIntensity({})
  }, [])

  useEffect(() => {
    updateSelectionMetrics()
    const textarea = scriptTextareaRef.current
    if (!textarea) return
    const handler = () => updateSelectionMetrics()
    textarea.addEventListener('select', handler)
    textarea.addEventListener('keyup', handler)
    textarea.addEventListener('mouseup', handler)
    textarea.addEventListener('input', handler)
    return () => {
      textarea.removeEventListener('select', handler)
      textarea.removeEventListener('keyup', handler)
      textarea.removeEventListener('mouseup', handler)
      textarea.removeEventListener('input', handler)
    }
  }, [updateSelectionMetrics])

  useEffect(() => {
    updateSelectionMetrics()
  }, [text, updateSelectionMetrics])

  const generate = async () => {
    setLoading(true)
    setStatus('Generating audio...')
    setError(null)
    setAudioUrl(null)
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voice,
          rate,
          pitch,
          format,
          provider,
          voiceId: activeVoice?.provider === 'openai' ? activeVoice?.openaiVoiceId :
            activeVoice?.elevenVoiceId,
        }),
      })
      if (!res.ok) throw new Error(await res.text())
      const data = await res.json()
      if (!data?.url) throw new Error('Missing audio url from API')
      setAudioUrl(data.url)
      const item = { id: `${Date.now()}`, createdAt: Date.now(), voice, url: data.url, format, provider }
      setHistory((h) => {
        const next = [item, ...h].slice(0, 10)
        try { localStorage.setItem('tts_history', JSON.stringify(next)) } catch { }
        return next
      })
      setStatus('Ready')
    } catch (e: any) {
      setError(e?.message || 'Failed to generate audio')
      setStatus('Error')
    } finally {
      setLoading(false)
    }
  }

  const assistantProvider = 'nova' as const

  const resetAssistantState = () => {
    setAssistOutput('')
    setAssistInput('')
  }

  const clearReference = () => {
    setChipReference(false)
    setReferenceText('')
    setReferenceFileName('')
    if (referenceInputRef.current) {
      referenceInputRef.current.value = ''
    }
  }

  const handleReferenceFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    // Only allow simple text-like files
    const allowedExtensions = ['.txt', '.md', '.srt', '.vtt']
    const lowerName = file.name.toLowerCase()
    const isAllowed = allowedExtensions.some((ext) => lowerName.endsWith(ext))
    if (!isAllowed) {
      setAssistOutput('Please upload a text-based reference file (.txt, .md, .srt, .vtt).')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      const textContent = typeof reader.result === 'string' ? reader.result : ''
      setReferenceText(textContent)
      setChipReference(true)
      setReferenceFileName(file.name)
    }
    reader.onerror = () => {
      setAssistOutput('Failed to read reference file.')
    }
    reader.readAsText(file)
  }

  const askAssistant = async () => {
    if (!assistInput.trim()) return

    setAssistLoading(true)
    setAssistOutput('')
    try {
      const tags = [
        chipReference ? 'Reference' : '',
        chipEnhance ? 'Enhance' : '',
      ].filter(Boolean).join(' | ')

      let basePrompt: string

      if (chipEnhance) {
        // Enhance mode: write a polished narration/script directly from the user's request
        basePrompt = `You are a world-class script writer. Based on the request below, write a polished narration script suitable for text-to-speech.\n\nIf the user asks for a short story, write the full story. If they ask to improve or expand a script, return the improved script.\n\nReturn ONLY the final script text, with no explanations, headings, bullet points, or extra commentary. Do NOT repeat the user's request sentence or any meta-instructions.\n\nREQUEST OR SCRIPT (do not echo this back):\n${assistInput.trim() || 'Write a short introduction for a one-minute voiceover about ClipNarrate.'}`
      } else {
        // Default behavior: act like a copy editor and return ONLY the cleaned-up script
        basePrompt = `You are a professional copy editor. Rewrite the following script with correct punctuation, capitalization, and grammar, while keeping the meaning and tone the same.\n\nReturn ONLY the revised script text, with no explanations, headings, bullet points, or extra commentary. Do NOT repeat the user's original sentence or any meta-instructions.\n\nSCRIPT (do not echo this back):\n${assistInput.trim() || 'Polish this script for a one-minute voiceover.'}`
      }

      const composed = `${basePrompt}${tags ? `\n\n[${tags}]` : ''}`

      const contextParts = [text]
      if (chipReference && referenceText.trim()) {
        contextParts.push(`\n\n[REFERENCE]\n${referenceText.trim()}`)
      }

      const res = await fetch('/api/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: composed, context: contextParts.join('\n\n'), provider: assistantProvider }),
      })
      if (!res.ok) throw new Error(await res.text())
      const data = await res.json()
      setAssistOutput(String(data?.text || '').trim())
    } catch (e: any) {
      setAssistOutput(e?.message || 'Assistant request failed')
    } finally {
      setAssistLoading(false)
    }
  }

  const download = () => {
    if (!audioUrl) return
    const link = document.createElement('a')
    link.href = audioUrl
    link.download = `tts.${format}`
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  // Load history on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem('tts_history')
      if (raw) setHistory(JSON.parse(raw))
      const prov = localStorage.getItem('tts_provider')
      if (prov === 'elevenlabs' || prov === 'openai' || prov === 'google' || prov === 'placeholder') {
        setProvider(prov as any)
      }
    } catch { }
  }, [])

  // Keyboard shortcuts: Cmd/Ctrl+Enter to generate
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'enter') {
        e.preventDefault()
        if (!loading && text.trim()) generate()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [text, loading, voice, rate, pitch, format])

  useEffect(() => {
    try {
      localStorage.setItem('tts_provider', provider)
    } catch { }
  }, [provider])

  useEffect(() => {
    if (!voiceCatalogOpen) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setVoiceCatalogOpen(false)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [voiceCatalogOpen])

  useEffect(() => {
    const previousBodyOverflow = document.body.style.overflow
    const previousHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousHtmlOverflow
    }
  }, [])

  return (
    <>
      {activeView === 'studio' ? (
        <div className="relative flex h-screen min-h-screen overflow-hidden bg-background text-foreground">
          <div className="flex flex-1 min-h-0 flex-col overflow-hidden px-10 pb-32 pt-12">
            <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-muted-foreground/70">Speech Studio</p>
                <h1 className="mt-3 text-3xl font-semibold text-foreground">Speech Synthesis</h1>
                <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
                  Start typing here to unleash the power of speech synthesis to generate speech. Use inline markers such as
                  <span className="mx-1 rounded bg-secondary px-1.5 py-0.5 font-mono text-xs text-primary">&lt;#0.5s&gt;</span>
                  to add pauses between sentences.
                </p>
              </div>
              <div className="flex flex-col items-end gap-3 text-xs uppercase tracking-[0.32em] text-muted-foreground/70">
                <div className="inline-flex rounded-full bg-card/80 p-1 shadow-sm border border-border/50">
                  <button
                    type="button"
                    onClick={() => setActiveView('studio')}
                    className="px-4 py-1.5 text-[0.7rem] font-semibold rounded-full transition bg-primary text-primary-foreground shadow-md"
                  >
                    Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('history')}
                    className="px-4 py-1.5 text-[0.7rem] font-semibold rounded-full transition text-muted-foreground hover:bg-secondary/50"
                  >
                    History
                  </button>
                </div>
                <div className="flex items-center gap-8 text-xs text-muted-foreground">
                  <div>
                    <span className="block text-[0.62rem] text-muted-foreground/60">Characters</span>
                    <span className="mt-1 block text-xl font-semibold text-foreground">{characterCount.toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="block text-[0.62rem] text-muted-foreground/60">Words</span>
                    <span className="mt-1 block text-xl font-semibold text-foreground">{wordCount}</span>
                  </div>
                </div>
              </div>
            </header>

            <div className="mt-8 flex flex-col overflow-hidden rounded-[26px] border border-border/50 bg-card shadow-xl">
              <div className="flex items-center justify-between gap-4 border-b border-border/50 px-8 py-6">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">Script Canvas</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Draft your narration with inline controls for pauses, emphasis, pronunciation, and mood cues.</p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
                    <span>Status:</span>
                    <span
                      className={cn(
                        'rounded-full px-3 py-1 text-xs font-medium uppercase tracking-[0.28em] transition',
                        status === 'Error'
                          ? 'bg-destructive/10 text-destructive'
                          : status === 'Generating audio...'
                            ? 'bg-primary/10 text-primary'
                            : 'bg-green-500/10 text-green-600'
                      )}
                    >
                      {status}
                    </span>
                  </div>
                  <div className="hidden h-4 w-px rounded-full bg-border md:block" />
                  <div className="flex items-center gap-2">
                    <span>Selection:</span>
                    <span className="rounded-full bg-secondary px-3 py-1 font-semibold text-primary">{selectionLength} chars</span>
                  </div>
                </div>
              </div>

              <div className="px-8 py-4">
                <div className="flex flex-wrap gap-2">
                  {toolbarActions.map((action) => (
                    <button
                      key={action.id}
                      type="button"
                      onClick={() => handleToolbarAction(action.id)}
                      className="group inline-flex items-center gap-2 rounded-full border border-border/50 bg-secondary/30 px-4 py-2 text-xs font-medium text-muted-foreground transition hover:border-primary hover:bg-card hover:text-primary"
                    >
                      <action.icon className="h-4 w-4 text-primary transition group-hover:text-primary" />
                      {action.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="px-8 pb-8">
                <textarea
                  ref={scriptTextareaRef}
                  className="min-h-[200px] w-full resize-none rounded-2xl border border-border/50 bg-background/50 px-5 py-5 text-base leading-relaxed text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/50"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.key === 'Backspace' || e.key === 'Delete') && !e.ctrlKey && !e.metaKey && !e.altKey) {
                      const el = e.currentTarget
                      const allSelected = el.selectionStart === 0 && el.selectionEnd === text.length
                      if (allSelected) {
                        e.preventDefault()
                        setText('')
                        requestAnimationFrame(() => {
                          el.focus()
                          el.setSelectionRange(0, 0)
                          updateSelectionMetrics()
                        })
                      }
                    }
                  }}
                  onSelect={updateSelectionMetrics}
                  onKeyUp={updateSelectionMetrics}
                  onMouseUp={updateSelectionMetrics}
                  placeholder="Paste or write your script here. Add pauses with [pause duration='1s'] or mood cues like [mood tone='uplifting']."
                />

                {audioUrl && (
                  <div className="mt-5 rounded-2xl border border-border/50 bg-secondary/20 p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-foreground">{activeVoice?.label ?? 'Generated voice'}</p>
                        <p className="text-xs text-muted-foreground">{format.toUpperCase()} • {provider.toUpperCase()}</p>
                      </div>
                      <audio
                        controls
                        src={audioUrl}
                        className="w-full md:w-64 overflow-hidden rounded-lg border border-border/50 bg-background"
                      />
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Button
                    onClick={generate}
                    disabled={loading || !text.trim()}
                    className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Megaphone className="h-4 w-4" />}{' '}
                    {loading ? 'Generating…' : 'Generate Voiceover'}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!audioUrl}
                    onClick={download}
                    className="rounded-full border border-border/50 bg-secondary/30 px-6 py-3 text-sm font-semibold text-foreground transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Download className="mr-2 h-4 w-4" /> Download
                  </Button>
                </div>

                {error ? (
                  <div className="mt-3 rounded-xl border border-[#ffd8d8] bg-[#fff2f2] p-3 text-sm text-[#c83636]">{error}</div>
                ) : null}
              </div>

            </div>
          </div>

          <aside className="relative w-[420px] shrink-0 border-l border-border/50 bg-card/50 text-foreground backdrop-blur-sm">
            <div className="flex h-full flex-col">
              <div className="flex items-center justify-between border-b border-border/50 px-8 py-6">
                <h2 className="text-sm font-semibold uppercase tracking-[0.32em] text-muted-foreground/70">Settings</h2>
                <button type="button" onClick={resetPanel} className="text-xs font-medium text-primary transition hover:text-primary/80">Reset</button>
              </div>
              <div className="flex-1 overflow-y-auto px-8 pb-32">
                <section className="mt-6 rounded-[24px] border border-border/50 bg-secondary/20 px-4 py-4 shadow-sm">
                  <div
                    className="relative flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-3 text-white shadow-[0_10px_24px_rgba(41,64,132,0.22)]"
                    style={{ backgroundImage: activeVoice?.gradient ?? 'linear-gradient(135deg, #5c6cff 0%, #86a3ff 100%)' }}
                  >
                    <div className="relative flex h-11 w-11 flex-none items-center justify-center">
                      <span
                        className="absolute inset-0 rounded-2xl bg-gradient-to-br opacity-90"
                        style={{ backgroundImage: activeVoice?.gradient ?? 'linear-gradient(135deg, #5c6cff 0%, #86a3ff 100%)' }}
                      />
                      <span className="absolute inset-0 rounded-2xl border border-white/40 shadow-[0_8px_18px_rgba(28,42,99,0.28)]" />
                      {activeVoice ? <activeVoice.icon className="relative h-5 w-5 text-white drop-shadow" /> : <Waves className="relative h-5 w-5 text-white drop-shadow" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.55rem] font-semibold uppercase tracking-[0.3em] text-white/70">Current voice</p>
                      <h3 className="mt-1 text-base font-semibold leading-tight text-white drop-shadow-sm truncate">
                        {activeVoice?.label ?? 'Select a voice'}
                      </h3>
                      <p className="mt-1 text-[0.64rem] text-white/80">{activeVoice?.accent ?? 'Choose accent'} • {activeVoice?.tone ?? 'Set tone'}</p>
                      <p className="mt-1 line-clamp-2 text-[0.62rem] text-white/75">
                        {activeVoice?.description ?? 'Pick a narrator profile from Explore voices to get started.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVoiceCatalogOpen(true)}
                      className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white/25 text-white transition hover:bg-white/35"
                      aria-label="Change voice"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-6">
                    <p className="text-[0.62rem] font-semibold uppercase tracking-[0.24em] text-muted-foreground/70">Format</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {formatOptions.map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setFormat(fmt)}
                          className={cn(
                            'rounded-full border border-border/50 bg-background px-2.5 py-1.5 text-[0.58rem] font-semibold uppercase tracking-[0.28em] text-muted-foreground transition hover:border-primary/50 hover:text-primary',
                            format === fmt ? 'border-primary bg-primary/10 text-primary shadow-sm' : ''
                          )}
                        >
                          {fmt.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                <section className="mt-6 space-y-6">
                  <ParameterControl
                    label="Playback Speed"
                    description="Control pacing for narration, ads, or long-form dialogue."
                    value={rate}
                    onChange={setRate}
                    min={0.5}
                    max={2}
                    step={0.05}
                    suffix="x"
                    presets={[0.75, 1, 1.25, 1.5]}
                  />
                  <ParameterControl
                    label="Pitch"
                    description="Adjust vocal timbre for brighter or deeper resonance."
                    value={pitch}
                    onChange={setPitch}
                    min={-6}
                    max={6}
                    step={0.1}
                    presets={[-2, 0, 2, 4]}
                  />
                </section>

                <section className="mt-6 rounded-2xl border border-border/50 bg-card px-5 py-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Emotion & Styling</h3>
                      <p className="text-xs text-muted-foreground">Blend presets to guide delivery.</p>
                    </div>
                    <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">{selectedEmotions.length} active</span>
                  </div>
                  <div className="mt-4 grid gap-2">
                    {emotionPresets.map((preset) => {
                      const active = selectedEmotions.includes(preset.id)
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => toggleEmotion(preset.id)}
                          className={cn(
                            'flex items-center justify-between rounded-xl border border-border/50 bg-secondary/20 px-4 py-3 text-left text-sm text-muted-foreground transition hover:border-primary/50',
                            active ? 'border-primary bg-primary/10 text-primary shadow-sm' : ''
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <preset.icon className="h-4 w-4 text-primary" />
                            <div>
                              <p className="text-sm font-semibold">{preset.label}</p>
                              <p className="text-xs text-muted-foreground/80">{preset.tone}</p>
                            </div>
                          </div>
                          <span className="text-[0.7rem] uppercase tracking-[0.28em] text-muted-foreground/60">{active ? 'On' : 'Add'}</span>
                        </button>
                      )
                    })}
                  </div>
                  {selectedEmotions.length > 0 ? (
                    <div className="mt-4 space-y-3">
                      {selectedEmotions.map((emotionId) => {
                        const preset = emotionPresets.find((p) => p.id === emotionId)
                        const intensity = emotionIntensity[emotionId] ?? 60
                        return (
                          <div key={emotionId} className="rounded-xl border border-border/50 bg-card px-4 py-4">
                            <div className="flex items-center justify-between text-sm text-muted-foreground">
                              <div className="flex items-center gap-2">
                                {preset ? <preset.icon className="h-4 w-4 text-primary" /> : null}
                                <span>{preset?.label ?? emotionId}</span>
                              </div>
                              <span className="text-xs text-muted-foreground/80">Intensity {intensity}%</span>
                            </div>
                            <Slider
                              value={[intensity]}
                              min={0}
                              max={100}
                              step={5}
                              onValueChange={(vals) => updateEmotionIntensity(emotionId, vals[0] ?? 0)}
                              className="mt-3"
                            />
                          </div>
                        )
                      })}
                    </div>
                  ) : null}

                  <div className="mt-4">
                    <label htmlFor="style-notes" className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground/70">Style notes</label>
                    <textarea
                      id="style-notes"
                      value={styleNotes}
                      onChange={(e) => setStyleNotes(e.target.value)}
                      placeholder="e.g. Add emphasis to launch phrases, pause 2s before the CTA."
                      className="mt-2 h-24 w-full resize-none rounded-xl border border-border/50 bg-secondary/20 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </section>
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <div className="relative flex h-screen min-h-screen overflow-hidden bg-background text-foreground">
          <div className="flex flex-1 min-h-0 flex-col overflow-hidden px-10 pb-32 pt-12">
            <header className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-muted-foreground/70">Speech Studio</p>
                <h1 className="mt-3 text-3xl font-semibold text-foreground">History</h1>
              </div>
              <div className="flex flex-col items-end gap-3 text-xs text-muted-foreground">
                <div className="inline-flex rounded-full bg-card/80 p-1 shadow-sm border border-border/50">
                  <button
                    type="button"
                    onClick={() => setActiveView('studio')}
                    className="px-4 py-1.5 text-[0.7rem] font-semibold rounded-full transition text-muted-foreground hover:bg-secondary/50"
                  >
                    Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('history')}
                    className="px-4 py-1.5 text-[0.7rem] font-semibold rounded-full transition bg-primary text-primary-foreground shadow-md"
                  >
                    History
                  </button>
                </div>
                <span className="text-xs uppercase tracking-[0.28em] text-muted-foreground/70">{history.length} saved</span>
              </div>
            </header>

            <div className="mt-8 flex-1 overflow-hidden rounded-[26px] border border-border/50 bg-card shadow-xl">
              <div className="h-full overflow-y-auto px-8 py-6">
                {history.length === 0 ? (
                  <div className="mt-2 rounded-xl border border-dashed border-border/50 bg-secondary/10 p-4 text-sm text-muted-foreground">
                    No previous renders yet. Generated clips will appear here with quick download links.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {history.map((h) => (
                      <div key={h.id} className="rounded-xl border border-border/50 bg-card p-4">
                        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                          <div>
                            <p className="text-sm font-semibold text-foreground">{voiceProfiles.find((profile) => profile.id === h.voice)?.label ?? h.voice}</p>
                            <p className="text-xs text-muted-foreground">{new Date(h.createdAt).toLocaleString()} • {h.provider.toUpperCase()}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <audio controls src={h.url} className="w-44 overflow-hidden rounded-lg border border-border/50 bg-background" />
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                const link = document.createElement('a')
                                link.href = h.url
                                link.download = `tts.${h.format}`
                                document.body.appendChild(link)
                                link.click()
                                link.remove()
                              }}
                              className="rounded-full border border-border/50 bg-secondary/30 px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-foreground transition hover:border-primary hover:text-primary"
                            >
                              <Download className="mr-2 h-4 w-4" /> Save
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {chipReference && referenceFileName && (
        <div className="fixed bottom-[7.6rem] left-0 right-0 z-40 flex justify-center px-4">
          <div className="w-full max-w-4xl mx-auto flex justify-start">
            <div className="ml-4 inline-flex max-w-xs items-center gap-2 rounded-full border border-border/50 bg-card px-3 py-1 text-[11px] text-foreground shadow-sm">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-[0.6rem] font-semibold text-primary">
                Ref
              </div>
              <span className="truncate">
                {referenceFileName}
              </span>
              <button
                type="button"
                onClick={clearReference}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#f4f6ff] text-[#8b96c1] hover:bg-[#e4e8ff] hover:text-[#4a6cff]"
                aria-label="Remove reference"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="fixed bottom-4 left-0 right-0 z-30 flex justify-center px-4">
        <div className="relative w-full max-w-4xl rounded-2xl border border-border/50 bg-card px-5 pb-3 pt-3 shadow-lg">
          <div className="flex items-start gap-2">
            <textarea
              className="flex-1 bg-transparent px-1 text-sm text-foreground outline-none placeholder:text-muted-foreground/50 resize-none overflow-y-auto"
              placeholder="Describe an edit..."
              value={assistInput}
              onChange={(e) => {
                setAssistInput(e.target.value)
                const el = e.currentTarget
                el.style.height = 'auto'
                const lineHeight = 20 // px, approximate line height
                const maxHeight = lineHeight * 5
                const newHeight = Math.min(el.scrollHeight, maxHeight)
                el.style.height = `${newHeight}px`
                el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden'
              }}
              rows={1}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'enter') {
                  e.preventDefault()
                  askAssistant()
                }
              }}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between text-xs text-[#6f7ba6]">
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => {
                  referenceInputRef.current?.click()
                }}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 transition ${chipReference ? 'bg-secondary text-primary font-medium' : 'text-muted-foreground hover:text-primary'}`}
              >
                <Upload className="h-6 w-6" /> Reference
              </button>
              <button
                onClick={() => setChipEnhance((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 transition ${chipEnhance ? 'bg-secondary text-primary font-medium' : 'text-muted-foreground hover:text-primary'}`}
              >
                <Sparkles className="h-3 w-3" /> Enhance
              </button>
            </div>
            <input
              ref={referenceInputRef}
              type="file"
              accept=".txt,.md,.srt,.vtt,text/plain"
              className="hidden"
              onChange={handleReferenceFileChange}
            />
            <div className="mt-3 flex items-center gap-3 sm:mt-0">
              <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border/50 bg-secondary/10 text-foreground shadow-sm transition hover:bg-secondary/20">
                <Mic className="h-4 w-4" />
              </button>
              <Button
                onClick={askAssistant}
                disabled={assistLoading || !assistInput.trim()}
                className={`flex h-12 w-12 items-center justify-center rounded-full text-lg font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition ${assistInput.trim() ? 'bg-primary hover:bg-primary/90' : 'bg-primary/50 cursor-not-allowed'}`}
                title={assistInput.trim() ? 'Send' : 'Type something to enable'}
                aria-label="Send"
              >
                {assistLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : <ArrowUp className="h-9 w-9" />}
              </Button>
            </div>
          </div>
          <div className="sr-only" aria-live="polite">{assistLoading ? 'Assistant working...' : assistOutput ? 'Assistant response ready' : ''}</div>
        </div>
      </div>

      {assistOutput && (
        <div className="fixed inset-0 z-[1040] flex items-center justify-center px-4 py-10">
          <div
            className="absolute inset-0 bg-[#0b1126]/40 backdrop-blur-sm"
            aria-hidden="true"
            onClick={() => setAssistOutput('')}
          />
          <div className="relative z-[1050] w-full max-w-3xl rounded-2xl border border-border/50 bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border/50 px-5 py-3">
              <h2 className="text-sm font-semibold text-foreground">Assistant suggestion</h2>
              <button
                type="button"
                onClick={() => setAssistOutput('')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/50 text-muted-foreground hover:border-primary hover:text-primary"
                aria-label="Close assistant output"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto px-5 py-4 text-sm text-foreground/90 whitespace-pre-wrap">
              {assistOutput}
            </div>
            <div className="flex justify-end gap-2 border-t border-border/50 bg-secondary/10 px-5 py-3">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setText(assistOutput)
                  resetAssistantState()
                }}
              >
                Replace
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setText((prev) => `${prev}${prev ? '\n\n' : ''}${assistOutput}`)
                  resetAssistantState()
                }}
              >
                Append
              </Button>
            </div>
          </div>
        </div>
      )}

      {voiceCatalogOpen ? (
        <div className="fixed inset-0 z-[1050] flex items-center justify-center px-5 py-12">
          <div
            className="absolute inset-0 bg-[#0b1126]/40 backdrop-blur-xl transition-opacity"
            aria-hidden="true"
            onClick={() => setVoiceCatalogOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-[1060] flex max-h-[calc(100vh-6rem)] w-full max-w-5xl flex-col overflow-hidden rounded-[32px] border border-border/50 bg-card/95 shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-start justify-between gap-6 border-b border-border/50 px-8 py-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground/70">Voice Library</p>
                <h2 className="mt-2 text-2xl font-semibold text-foreground">Explore all voices</h2>
                <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Browse the full ClipNarrate collection with curated gradients and brand-ready personas across categories.</p>
              </div>
              <button
                type="button"
                onClick={() => setVoiceCatalogOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border/50 text-muted-foreground transition hover:border-primary hover:text-primary"
                aria-label="Close voice catalog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-8 py-8">
              {voicesLoading ? (
                <div className="flex h-full items-center justify-center text-sm text-[#5c6aa5]">
                  Loading ElevenLabs voices…
                </div>
              ) : voicesError ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-destructive/20 bg-destructive/5 text-destructive">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-base font-semibold text-foreground">Unable to load ElevenLabs voices</p>
                    <p className="mt-1 max-w-sm text-sm text-muted-foreground">Check your ELEVENLABS_API_KEY in .env or try again later.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setVoicesLoading(true)
                      setVoicesError(null)
                      fetch('/api/elevenlabs/voices')
                        .then(async (res) => {
                          if (!res.ok) throw new Error(await res.text())
                          const data = await res.json()
                          if (Array.isArray(data.voices)) {
                            setElevenVoices(data.voices)
                          } else {
                            throw new Error('Unexpected response')
                          }
                        })
                        .catch((err: any) => setVoicesError(err?.message || 'Unable to load ElevenLabs voices'))
                        .finally(() => setVoicesLoading(false))
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-[#dfe5ff] px-4 py-2 text-sm font-semibold text-[#4a6cff] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <div className="space-y-8">
                  {voiceCategories.map((category) => (
                    <section key={category.title} className="space-y-3">
                      <div>
                        <h3 className="text-base font-semibold text-foreground">{category.title}</h3>
                        <p className="text-[0.62rem] uppercase tracking-[0.28em] text-muted-foreground/70">{category.items.length} Voices</p>
                      </div>
                      <div className="space-y-2.5">
                        {category.items.map((profile) => {
                          const providerLabel = providerOptions.find((option) => option.id === profile.provider)?.label ?? profile.provider
                          return (
                            <CatalogVoiceRow
                              key={profile.id}
                              profile={profile}
                              active={voice === profile.id}
                              providerLabel={providerLabel}
                              onSelect={() => handleVoiceSelect(profile.id)}
                              onPreview={() => handleVoicePreview(profile.id)}
                              previewLoading={previewLoading}
                            />
                          )
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-4 border-t border-border/50 bg-secondary/10 px-8 py-6 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-card text-primary shadow-sm border border-border/50">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold text-foreground">Curated signature voices</p>
                  <p>Our creative team hand-tunes gradients, pacing, and inflection for every profile.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVoiceCatalogOpen(false)}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition hover:bg-primary/90"
              >
                Use selected voice
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="sr-only" aria-live="polite">{status}</div>
    </>
  )
}

const VoiceCatalogCard: React.FC<{ profile: VoiceProfile; active: boolean; onSelect: () => void }> = ({ profile, active, onSelect }) => (
  <button
    type="button"
    onClick={onSelect}
    style={{ backgroundImage: profile.gradient }}
    className={cn(
      'group relative overflow-hidden rounded-2xl px-4 py-4 text-left text-white shadow-[0_18px_32px_rgba(38,48,120,0.22)] transition hover:-translate-y-0.5 hover:shadow-[0_26px_46px_rgba(36,56,140,0.28)] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#e4e9ff]',
      active ? 'ring-2 ring-offset-2 ring-[#ffffff] ring-offset-[#e4e9ff]' : 'opacity-95 hover:opacity-100'
    )}
  >
    <div className="absolute inset-0 bg-gradient-to-br from-black/10 via-transparent to-black/20 opacity-0 transition group-hover:opacity-30" />
    <div className="relative flex items-start justify-between gap-4">
      <div>
        <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-2.5 py-1 text-[0.6rem] font-semibold uppercase tracking-[0.28em] text-white/80">
          {profile.tags.join(' • ')}
        </span>
        <h4 className="mt-2 text-lg font-semibold drop-shadow-sm">{profile.label}</h4>
        <p className="mt-1 text-xs text-white/80">{profile.accent} • {profile.tone}</p>
        <p className="mt-2 text-xs text-white/75">Best for {profile.useCase}</p>
      </div>
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/25 text-white backdrop-blur">
        <profile.icon className="h-6 w-6" />
      </div>
    </div>
    {active ? (
      <span className="absolute bottom-3 right-4 inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-[0.62rem] font-semibold uppercase tracking-[0.3em] text-[#1d2760]">
        Active
      </span>
    ) : null}
  </button>
)
