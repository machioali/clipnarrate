'use client'

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ArrowUp,
  BadgeInfo,
  Bookmark,
  ChevronRight,
  Download,
  FileAudio,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Upload,
  Video,
  Wand2,
  Waves,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { cn } from '@/lib/utils'

const VIDEO_ACCEPTED_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
]

const AUDIO_ACCEPTED_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/x-flac',
]

const MAX_SOURCE_SIZE_MB = 400
const MAX_AUDIO_SIZE_MB = 200

const CONFIDENCE_PRESETS = [0, 0.25, 0.5, 0.75, 0.9]

type Segment = {
  id: string
  startSec: number
  endSec: number
  text: string
  confidence?: number
}

export default function ChangeTrackAudioPage() {
  const [status, setStatus] = useState<'Idle' | 'Uploading' | 'Transcribing' | 'Success' | 'Error'>(
    'Idle'
  )
  const [renderStatus, setRenderStatus] = useState<'Idle' | 'Processing' | 'Success' | 'Error'>('Idle')
  const [error, setError] = useState<string | null>(null)
  const [renderError, setRenderError] = useState<string | null>(null)

  const [videoFile, setVideoFile] = useState<File | null>(null)
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [replacementAudioFile, setReplacementAudioFile] = useState<File | null>(null)
  const [replacementAudioUrl, setReplacementAudioUrl] = useState<string | null>(null)
  const [outputUrl, setOutputUrl] = useState<string | null>(null)

  const [segments, setSegments] = useState<Segment[]>([])
  const [rawSegments, setRawSegments] = useState<Segment[]>([])
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.4)
  const [autoParagraph, setAutoParagraph] = useState(true)

  const [transcript, setTranscript] = useState('')
  const [joinedTranscript, setJoinedTranscript] = useState('')

  const [assistInput, setAssistInput] = useState('')
  const [assistOutput, setAssistOutput] = useState('')
  const [assistLoading, setAssistLoading] = useState(false)
  const [chipSummary, setChipSummary] = useState(false)
  const [chipKeywords, setChipKeywords] = useState(false)
  const [chipActions, setChipActions] = useState(false)

  const [language, setLanguage] = useState('auto')
  const [model, setModel] = useState('base')
  const [audioOffsetMs, setAudioOffsetMs] = useState(0)

  const [isPreviewing, setIsPreviewing] = useState(false)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null)
  const transcriptContainerRef = useRef<HTMLDivElement | null>(null)

  const stats = useMemo(() => {
    const wordCount = transcript.trim() ? transcript.trim().split(/\s+/).length : 0
    return { words: wordCount, chars: transcript.length, segments: segments.length }
  }, [transcript, segments.length])

  const formattedDuration = useMemo(() => {
    if (!segments.length) return '0:00'
    const endSec = segments[segments.length - 1]?.endSec ?? 0
    const minutes = Math.floor(endSec / 60)
    const seconds = Math.floor(endSec % 60)
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
  }, [segments])

  const validatedTranscript = useMemo(() => {
    return joinedTranscript.trim() ? joinedTranscript.trim() : 'No transcription yet.'
  }, [joinedTranscript])

  const formatTimestamp = useCallback((seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }, [])

  const revokeUrl = useCallback((url: string | null) => {
    if (url) URL.revokeObjectURL(url)
  }, [])

  const filterSegments = useCallback((source: Segment[], threshold: number) => {
    const filtered = source.filter((seg) => {
      const confidence = typeof seg.confidence === 'number' ? seg.confidence : 1
      return confidence >= threshold
    })

    const deduped: Segment[] = []
    const seen = new Set<string>()

    filtered.forEach((seg) => {
      const key = `${seg.startSec.toFixed(2)}-${seg.endSec.toFixed(2)}-${seg.text.trim()}`
      if (seen.has(key)) return
      seen.add(key)
      deduped.push(seg)
    })

    return deduped.sort((a, b) => a.startSec - b.startSec)
  }, [])

  const handleVideoSelection = useCallback(
    (file: File | null) => {
      if (!file) {
        setVideoFile(null)
        revokeUrl(videoUrl)
        setVideoUrl(null)
        setRawSegments([])
        setSegments([])
        setTranscript('')
        setJoinedTranscript('')
        setStatus('Idle')
        return
      }

      if (file.type && !VIDEO_ACCEPTED_TYPES.includes(file.type)) {
        setError('Unsupported source type. Please upload MP4, MOV, MKV, WEBM, or audio files.')
        setVideoFile(null)
        revokeUrl(videoUrl)
        setVideoUrl(null)
        return
      }

      const sizeMb = file.size / (1024 * 1024)
      if (sizeMb > MAX_SOURCE_SIZE_MB) {
        setError(`Source too large. Keep uploads under ${MAX_SOURCE_SIZE_MB}MB.`)
        setVideoFile(null)
        revokeUrl(videoUrl)
        setVideoUrl(null)
        return
      }

      setError(null)
      setVideoFile(file)
      revokeUrl(videoUrl)
      setVideoUrl(URL.createObjectURL(file))
      setOutputUrl(null)
      setRawSegments([])
      setSegments([])
      setTranscript('')
      setJoinedTranscript('')
      setStatus('Idle')
    },
    [revokeUrl, videoUrl]
  )

  const handleReplacementAudioSelection = useCallback(
    (file: File | null) => {
      const audioEl = previewAudioRef.current
      audioEl?.pause()
      if (audioEl) audioEl.currentTime = 0
      setIsPreviewing(false)

      if (!file) {
        setReplacementAudioFile(null)
        revokeUrl(replacementAudioUrl)
        setReplacementAudioUrl(null)
        setRenderStatus('Idle')
        return
      }

      if (file.type && !AUDIO_ACCEPTED_TYPES.includes(file.type)) {
        setRenderError('Unsupported replacement audio. Use MP3, WAV, OGG, or FLAC formats.')
        setReplacementAudioFile(null)
        revokeUrl(replacementAudioUrl)
        setReplacementAudioUrl(null)
        return
      }

      const sizeMb = file.size / (1024 * 1024)
      if (sizeMb > MAX_AUDIO_SIZE_MB) {
        setRenderError(`Replacement audio too large. Keep under ${MAX_AUDIO_SIZE_MB}MB.`)
        setReplacementAudioFile(null)
        revokeUrl(replacementAudioUrl)
        setReplacementAudioUrl(null)
        return
      }

      setRenderError(null)
      setReplacementAudioFile(file)
      revokeUrl(replacementAudioUrl)
      setReplacementAudioUrl(URL.createObjectURL(file))
      setOutputUrl(null)
      setRenderStatus('Idle')
    },
    [replacementAudioUrl, revokeUrl]
  )

  const onSourceDrop: React.DragEventHandler<HTMLDivElement> = useCallback(
    (event) => {
      event.preventDefault()
      const file = event.dataTransfer.files?.[0] ?? null
      handleVideoSelection(file)
    },
    [handleVideoSelection]
  )

  const onAudioDrop: React.DragEventHandler<HTMLDivElement> = useCallback(
    (event) => {
      event.preventDefault()
      const file = event.dataTransfer.files?.[0] ?? null
      handleReplacementAudioSelection(file)
    },
    [handleReplacementAudioSelection]
  )

  const resetSession = useCallback(() => {
    const audioEl = previewAudioRef.current
    audioEl?.pause()
    if (audioEl) audioEl.currentTime = 0
    setIsPreviewing(false)

    setStatus('Idle')
    setRenderStatus('Idle')
    setError(null)
    setRenderError(null)
    setSegments([])
    setRawSegments([])
    setTranscript('')
    setJoinedTranscript('')
    setAssistInput('')
    setAssistOutput('')
    setChipSummary(false)
    setChipKeywords(false)
    setChipActions(false)
    setAudioOffsetMs(0)

    revokeUrl(videoUrl)
    revokeUrl(replacementAudioUrl)
    revokeUrl(outputUrl)

    setVideoFile(null)
    setReplacementAudioFile(null)
    setVideoUrl(null)
    setReplacementAudioUrl(null)
    setOutputUrl(null)
  }, [outputUrl, replacementAudioUrl, revokeUrl, videoUrl])

  const joinSegments = useCallback((list: Segment[], paragraph: boolean) => {
    if (!list.length) return ''

    if (!paragraph) {
      return list.map((seg) => seg.text.trim()).join(' ').replace(/\s+/g, ' ').trim()
    }

    const chunks: string[] = []
    let current: string[] = []
    let previousEnd = list[0]?.endSec ?? 0

    list.forEach((seg) => {
      const gap = seg.startSec - previousEnd
      if (gap > 2 && current.length) {
        chunks.push(current.join(' ').trim())
        current = []
      }
      current.push(seg.text.trim())
      previousEnd = seg.endSec
    })

    if (current.length) chunks.push(current.join(' ').trim())
    return chunks.join('\n\n').trim()
  }, [])

  useEffect(() => {
    setSegments(filterSegments(rawSegments, confidenceThreshold))
  }, [rawSegments, confidenceThreshold, filterSegments])

  useEffect(() => {
    if (!segments.length) {
      setTranscript('')
      setJoinedTranscript('')
      return
    }

    const cleaned = segments.filter((seg) => seg.text.trim().length > 0)
    const flattened = cleaned
      .map((seg) => seg.text.trim())
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()

    setTranscript(flattened)
    setJoinedTranscript(joinSegments(cleaned, autoParagraph))
  }, [segments, autoParagraph, joinSegments])

  useEffect(() => {
    const el = transcriptContainerRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [segments])

  useEffect(() => {
    return () => {
      revokeUrl(videoUrl)
      revokeUrl(replacementAudioUrl)
      revokeUrl(outputUrl)
    }
  }, [outputUrl, replacementAudioUrl, revokeUrl, videoUrl])

  useEffect(() => {
    const audioEl = previewAudioRef.current
    if (!audioEl) return

    const handlePlay = () => setIsPreviewing(true)
    const handlePause = () => setIsPreviewing(false)

    audioEl.addEventListener('play', handlePlay)
    audioEl.addEventListener('pause', handlePause)
    audioEl.addEventListener('ended', handlePause)

    return () => {
      audioEl.removeEventListener('play', handlePlay)
      audioEl.removeEventListener('pause', handlePause)
      audioEl.removeEventListener('ended', handlePause)
    }
  }, [replacementAudioUrl])

  const transcribe = useCallback(async () => {
    if (!videoFile) {
      setError('Upload a source video or audio file first.')
      return
    }

    try {
      setStatus('Uploading')
      setError(null)
      setSegments([])
      setRawSegments([])
      setTranscript('')
      setJoinedTranscript('')

      const form = new FormData()
      form.append('audio', videoFile)
      form.append('language', language)
      form.append('model', model)

      setStatus('Transcribing')
      const response = await fetch('/api/stt', {
        method: 'POST',
        body: form,
      })

      if (!response.ok) {
        throw new Error(await response.text())
      }

      const payload = (await response.json()) as {
        success: boolean
        segments?: { startSec: number; endSec: number; text: string; confidence?: number }[]
        transcript?: string
        message?: string
      }

      if (!payload.success) {
        throw new Error(payload.message || 'Transcription failed. Please retry.')
      }

      const incoming = (payload.segments ?? []).map((seg, index) => ({
        id: `${seg.startSec}-${seg.endSec}-${index}`,
        startSec: seg.startSec,
        endSec: seg.endSec,
        text: seg.text,
        confidence: seg.confidence,
      }))

      setRawSegments(incoming)
      setStatus('Success')
    } catch (err) {
      console.error('[CTA] Transcribe error:', err)
      setError(err instanceof Error ? err.message : 'Failed to transcribe source. Try again.')
      setStatus('Error')
    }
  }, [language, model, videoFile])

  const handleAssist = useCallback(async () => {
    if (!assistInput.trim() && !joinedTranscript.trim()) return

    try {
      setAssistLoading(true)
      setAssistOutput('')

      const tags = [
        chipSummary ? 'Summary' : '',
        chipKeywords ? 'Keywords' : '',
        chipActions ? 'Action Items' : '',
      ]
        .filter(Boolean)
        .join(' | ')

      const prompt = assistInput.trim() || 'Summarize this finished video transcript.'
      const composed = `${prompt}${tags ? `\n\n[${tags}]` : ''}`

      const response = await fetch('/api/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: composed, context: joinedTranscript, provider: 'anthropic' }),
      })

      if (!response.ok) {
        throw new Error(await response.text())
      }

      const data = await response.json()
      setAssistOutput(String(data?.text ?? '').trim())
    } catch (err) {
      setAssistOutput(err instanceof Error ? err.message : 'Assistant failed to respond.')
    } finally {
      setAssistLoading(false)
    }
  }, [assistInput, joinedTranscript, chipActions, chipKeywords, chipSummary])

  const renderReplacement = useCallback(async () => {
    if (!videoFile) {
      setRenderError('Upload a source video before rendering.')
      return
    }
    if (!replacementAudioFile) {
      setRenderError('Upload a replacement audio track to continue.')
      return
    }

    try {
      setRenderStatus('Processing')
      setRenderError(null)
      setOutputUrl(null)

      const form = new FormData()
      form.append('video', videoFile)
      form.append('audio', replacementAudioFile)
      form.append('offsetSeconds', String(audioOffsetMs / 1000))
      form.append('transcript', joinedTranscript)

      const response = await fetch('/api/cta', {
        method: 'POST',
        body: form,
      })

      if (!response.ok) {
        throw new Error(await response.text())
      }

      const payload = (await response.json()) as { success: boolean; url?: string; message?: string }
      if (!payload.success || !payload.url) {
        throw new Error(payload.message || 'Failed to render merged video.')
      }

      setOutputUrl(payload.url)
      setRenderStatus('Success')
    } catch (err) {
      console.error('[CTA] Render error:', err)
      setRenderStatus('Error')
      setRenderError(err instanceof Error ? err.message : 'Failed to render new audio track.')
    }
  }, [audioOffsetMs, joinedTranscript, replacementAudioFile, videoFile])

  const scrubToSegment = useCallback((startSec: number) => {
    const videoEl = videoRef.current
    if (!videoEl) return
    videoEl.currentTime = startSec
    videoEl.play().catch(() => undefined)
  }, [])

  const togglePreview = useCallback(() => {
    const audioEl = previewAudioRef.current
    if (!audioEl) return
    if (audioEl.paused) {
      audioEl.play().catch(() => undefined)
    } else {
      audioEl.pause()
    }
  }, [])

  return (
    <div className="relative flex h-screen min-h-screen overflow-hidden bg-[#f7f8ff] text-[#1c2451]">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-10 pb-32 pt-12">
        <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Speech Studio</p>
            <h1 className="mt-3 text-3xl font-semibold text-[#1c2451]">Change Track Audio</h1>
            <p className="mt-3 max-w-2xl text-sm text-[#64709a]">
              Swap the soundtrack on any video using local Whisper transcripts for alignment. Upload a source video, generate its transcript, then blend in a new audio bed with fine control over offsets and summaries.
            </p>
          </div>
          <div className="flex items-center gap-8 text-xs uppercase tracking-[0.32em] text-[#7b84ad]">
            <div>
              <span className="block text-[0.62rem] text-[#a4aed6]">Duration</span>
              <span className="mt-1 block text-xl font-semibold text-[#1c2451]">{formattedDuration}</span>
            </div>
            <div>
              <span className="block text-[0.62rem] text-[#a4aed6]">Segments</span>
              <span className="mt-1 block text-xl font-semibold text-[#1c2451]">{stats.segments}</span>
            </div>
          </div>
        </header>

        <div className="mt-8 flex flex-col overflow-hidden rounded-[26px] border border-[#e2e7ff] bg-white shadow-[0_24px_60px_rgba(74,96,144,0.12)]">
          <div className="flex flex-col gap-4 border-b border-[#eef1ff] px-8 py-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#1c2451]">Audio Replacement Workspace</h2>
              <p className="mt-1 text-sm text-[#66739e]">Prepare your source and replacement tracks, then render a merged cut without leaving the dashboard.</p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#66739e]">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#4a6cff]" />
                <span>Status:</span>
                <span
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-medium uppercase tracking-[0.28em] transition',
                    status === 'Error'
                      ? 'bg-[#ffe5e5] text-[#d74c4c]'
                      : status === 'Transcribing' || status === 'Uploading'
                        ? 'bg-[#ecf0ff] text-[#4a6cff]'
                        : status === 'Success'
                          ? 'bg-[#e8f8f0] text-[#2f9c74]'
                          : 'bg-[#f0f3ff] text-[#4a5bb9]'
                  )}
                >
                  {status}
                </span>
              </div>
              <div className="hidden h-4 w-px rounded-full bg-[#dde4ff] md:block" />
              <div className="flex items-center gap-2">
                <span>Render:</span>
                <span
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-medium uppercase tracking-[0.28em] transition',
                    renderStatus === 'Error'
                      ? 'bg-[#ffe5e5] text-[#d74c4c]'
                      : renderStatus === 'Processing'
                        ? 'bg-[#ecf0ff] text-[#4a6cff]'
                        : renderStatus === 'Success'
                          ? 'bg-[#e8f8f0] text-[#2f9c74]'
                          : 'bg-[#f0f3ff] text-[#4a5bb9]'
                  )}
                >
                  {renderStatus}
                </span>
              </div>
            </div>
          </div>

          <div className="grid gap-6 px-8 py-6 lg:grid-cols-2">
            <div
              onDrop={onSourceDrop}
              onDragOver={(event) => {
                event.preventDefault()
                event.dataTransfer.dropEffect = 'copy'
              }}
              className="relative flex min-h-[220px] flex-col items-center justify-center gap-4 rounded-3xl border-2 border-dashed border-[#c7d2ff] bg-[#f8f9ff] px-6 py-10 text-center text-[#5d6aa3] transition hover:border-[#9fb1ff]"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-[#4a6cff] shadow-[0_12px_24px_rgba(74,108,255,0.24)]">
                <Video className="h-8 w-8" />
              </div>
              <div>
                <p className="text-base font-semibold text-[#1c2451]">
                  {videoFile ? videoFile.name : 'Drop source video or browse your files'}
                </p>
                <p className="mt-1 text-sm text-[#7d89b8]">
                  MP4, MOV, MKV, WEBM up to {MAX_SOURCE_SIZE_MB}MB. We keep processing on-device for privacy.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#dfe5ff] bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] shadow-sm transition hover:border-[#4a6cff] hover:text-[#2f3fa0]">
                  <Upload className="h-4 w-4" /> Browse
                  <input
                    type="file"
                    accept={VIDEO_ACCEPTED_TYPES.join(',')}
                    className="hidden"
                    onChange={(event) => handleVideoSelection(event.target.files?.[0] ?? null)}
                  />
                </label>
                <button
                  type="button"
                  onClick={resetSession}
                  className="inline-flex items-center gap-2 rounded-full border border-[#dfe5ff] bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                >
                  <RefreshCw className="h-4 w-4" /> Reset
                </button>
              </div>
              {error ? (
                <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#ffd8d8] bg-[#fff2f2] px-4 py-3 text-sm text-[#c83636]">
                  <BadgeInfo className="h-4 w-4" />
                  <span>{error}</span>
                </div>
              ) : null}
            </div>

            <div
              onDrop={onAudioDrop}
              onDragOver={(event) => {
                event.preventDefault()
                event.dataTransfer.dropEffect = 'copy'
              }}
              className="relative flex min-h-[220px] flex-col items-center justify-center gap-4 rounded-3xl border-2 border-dashed border-[#c7d2ff] bg-[#f8f9ff] px-6 py-10 text-center text-[#5d6aa3] transition hover:border-[#9fb1ff]"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-[#4a6cff] shadow-[0_12px_24px_rgba(74,108,255,0.24)]">
                <FileAudio className="h-8 w-8" />
              </div>
              <div>
                <p className="text-base font-semibold text-[#1c2451]">
                  {replacementAudioFile ? replacementAudioFile.name : 'Drop replacement audio or browse your files'}
                </p>
                <p className="mt-1 text-sm text-[#7d89b8]">
                  MP3, WAV, OGG, or FLAC up to {MAX_AUDIO_SIZE_MB}MB. Preview before rendering the final mix.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#dfe5ff] bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] shadow-sm transition hover:border-[#4a6cff] hover:text-[#2f3fa0]">
                  <Upload className="h-4 w-4" /> Browse
                  <input
                    type="file"
                    accept={AUDIO_ACCEPTED_TYPES.join(',')}
                    className="hidden"
                    onChange={(event) => handleReplacementAudioSelection(event.target.files?.[0] ?? null)}
                  />
                </label>
                <button
                  type="button"
                  onClick={togglePreview}
                  disabled={!replacementAudioUrl}
                  className="inline-flex items-center gap-2 rounded-full border border-[#dfe5ff] bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isPreviewing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {isPreviewing ? 'Stop Preview' : 'Preview'}
                </button>
              </div>
              {renderError ? (
                <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#ffd8d8] bg-[#fff2f2] px-4 py-3 text-sm text-[#c83636]">
                  <BadgeInfo className="h-4 w-4" />
                  <span>{renderError}</span>
                </div>
              ) : null}
              <audio ref={previewAudioRef} src={replacementAudioUrl ?? undefined} />
            </div>
          </div>

          {videoUrl ? (
            <div className="border-t border-[#eef1ff] px-8 py-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#ecf0ff] text-[#4a6cff]">
                    <Video className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#1c2451]">Source Preview</p>
                    <p className="text-xs text-[#7d89b8]">Review the original video before swapping audio.</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    onClick={transcribe}
                    disabled={status === 'Transcribing' || status === 'Uploading'}
                    className="rounded-full bg-gradient-to-r from-[#4a6cff] via-[#6287ff] to-[#7aa0ff] px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_36px_rgba(74,108,255,0.32)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {status === 'Transcribing' || status === 'Uploading' ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Wand2 className="mr-2 h-4 w-4" />
                    )}
                    {status === 'Transcribing' || status === 'Uploading' ? 'Transcribing…' : 'Transcribe Video'}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!videoUrl}
                    onClick={() => {
                      if (!videoUrl) return
                      const link = document.createElement('a')
                      link.href = videoUrl
                      link.download = videoFile?.name || 'source-video.mp4'
                      document.body.appendChild(link)
                      link.click()
                      link.remove()
                    }}
                    className="rounded-full border border-[#dfe5ff] bg-[#f8f9ff] px-6 py-3 text-sm font-semibold text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Download className="mr-2 h-4 w-4" /> Save Source
                  </Button>
                  <Button
                    onClick={renderReplacement}
                    disabled={!replacementAudioFile || renderStatus === 'Processing'}
                    className="rounded-full bg-[#1c2451] px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_36px_rgba(28,36,92,0.32)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {renderStatus === 'Processing' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Waves className="mr-2 h-4 w-4" />}
                    {renderStatus === 'Processing' ? 'Rendering…' : 'Render Replacement'}
                  </Button>
                </div>
              </div>
              <div className="mt-4 overflow-hidden rounded-2xl border border-[#dfe5ff] bg-[#f8f9ff]">
                <video ref={videoRef} controls src={videoUrl} className="aspect-video w-full" />
              </div>
            </div>
          ) : null}

          {outputUrl ? (
            <div className="border-t border-[#eef1ff] bg-[#f7f9ff] px-8 py-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e8f8f0] text-[#2f9c74]">
                    <Waves className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#1c2451]">Rendered Output</p>
                    <p className="text-xs text-[#7d89b8]">Preview the merged video with the new soundtrack.</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (!outputUrl) return
                      const link = document.createElement('a')
                      link.href = outputUrl
                      link.download = `cta-output-${Date.now()}.mp4`
                      document.body.appendChild(link)
                      link.click()
                      link.remove()
                    }}
                    className="rounded-full border border-[#dfe5ff] bg-[#f8f9ff] px-6 py-3 text-sm font-semibold text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                  >
                    <Download className="mr-2 h-4 w-4" /> Download
                  </Button>
                </div>
              </div>
              <div className="mt-4 overflow-hidden rounded-2xl border border-[#d2f2e4] bg-white">
                <video controls src={outputUrl} className="aspect-video w-full" />
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-6 border-t border-[#eef1ff] px-8 py-6 lg:flex-row">
            <div className="w-full space-y-6 lg:w-1/2">
              <section className="rounded-2xl border border-[#e4e8ff] bg-white px-5 py-5 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-[#1c2451]">Whisper Controls</h3>
                    <p className="text-xs text-[#66739e]">Fine tune language detection and segment filtering for cleaner transcripts.</p>
                  </div>
                  <span className="rounded-full bg-[#f0f3ff] px-3 py-1 text-xs font-semibold text-[#4a6cff]">Local</span>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label className="text-[0.62rem] font-semibold uppercase tracking-[0.24em] text-[#9aa4d0]">
                      Model
                    </label>
                    <select
                      value={model}
                      onChange={(event) => setModel(event.target.value)}
                      className="w-full rounded-xl border border-[#dfe5ff] bg-[#f8f9ff] px-4 py-3 text-sm text-[#1c2451] focus:border-[#4a6cff] focus:outline-none focus:ring-2 focus:ring-[#4a6cff]/20"
                    >
                      <option value="tiny">tiny – fastest</option>
                      <option value="base">base – balanced</option>
                      <option value="small">small – higher accuracy</option>
                      <option value="medium">medium – best quality</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[0.62rem] font-semibold uppercase tracking-[0.24em] text-[#9aa4d0]">
                      Language
                    </label>
                    <select
                      value={language}
                      onChange={(event) => setLanguage(event.target.value)}
                      className="w-full rounded-xl border border-[#dfe5ff] bg-[#f8f9ff] px-4 py-3 text-sm text-[#1c2451] focus:border-[#4a6cff] focus:outline-none focus:ring-2 focus:ring-[#4a6cff]/20"
                    >
                      <option value="auto">Auto-detect</option>
                      <option value="en">English</option>
                      <option value="es">Spanish</option>
                      <option value="fr">French</option>
                      <option value="de">German</option>
                      <option value="pt">Portuguese</option>
                      <option value="hi">Hindi</option>
                      <option value="ja">Japanese</option>
                    </select>
                  </div>
                </div>

                <div className="mt-6 rounded-2xl border border-[#e4e8ff] bg-[#f8f9ff] px-4 py-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-[#1c2451]">Confidence Threshold</p>
                      <p className="text-xs text-[#7d89b8]">Hide sections below the minimum Whisper confidence score.</p>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#4a6cff]">
                      {(confidenceThreshold * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="mt-3 space-y-3">
                    <Slider
                      min={0}
                      max={1}
                      step={0.05}
                      value={[confidenceThreshold]}
                      onValueChange={(value) => setConfidenceThreshold(value[0] ?? 0.4)}
                      className="[&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#4a6cff]"
                    />
                    <div className="flex flex-wrap gap-2 text-xs">
                      {CONFIDENCE_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setConfidenceThreshold(preset)}
                          className={cn(
                            'rounded-full border border-[#dfe5ff] px-3 py-1 font-semibold uppercase tracking-[0.18em] text-[#4a5bb9] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]',
                            Math.abs(confidenceThreshold - preset) < 0.01 && 'bg-[#ecf0ff] text-[#243292]'
                          )}
                        >
                          {(preset * 100).toFixed(0)}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between rounded-xl border border-[#e4e8ff] bg-[#f8f9ff] px-4 py-3 text-sm text-[#56649c]">
                  <span>Auto paragraph formatting</span>
                  <button
                    type="button"
                    onClick={() => setAutoParagraph((prev) => !prev)}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-full border border-[#dfe5ff] px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] transition',
                      autoParagraph ? 'bg-[#ecf0ff] text-[#243292]' : 'bg-white text-[#4a6cff]'
                    )}
                  >
                    {autoParagraph ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </section>

              <section className="rounded-2xl border border-[#e4e8ff] bg-white px-5 py-5 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-[#1c2451]">Alignment Tools</h3>
                    <p className="text-xs text-[#66739e]">Nudge the replacement track to sync with the transcript beats.</p>
                  </div>
                  <span className="rounded-full bg-[#f0f3ff] px-3 py-1 text-xs font-semibold text-[#4a6cff]">Offset</span>
                </div>
                <div className="mt-4 space-y-3">
                  <div className="flex items-center justify-between text-xs uppercase tracking-[0.24em] text-[#8b96c1]">
                    <span>Lead</span>
                    <span className="rounded-full bg-[#ecf0ff] px-3 py-1 text-xs font-semibold text-[#243292]">
                      {(audioOffsetMs / 1000).toFixed(2)}s
                    </span>
                    <span>Delay</span>
                  </div>
                  <Slider
                    min={-5000}
                    max={5000}
                    step={50}
                    value={[audioOffsetMs]}
                    onValueChange={(value) => setAudioOffsetMs(value[0] ?? 0)}
                    className="[&>[data-slider-track]]:h-[6px] [&>[data-slider-track]]:rounded-full [&>[data-slider-track]]:bg-[#e3e9ff] [&>[data-slider-range]]:bg-[#2f3fa0]"
                  />
                  <p className="text-xs text-[#7d89b8]">
                    Positive values delay the replacement audio. Negative values start it earlier than the source.
                  </p>
                </div>
              </section>

              <section className="rounded-2xl border border-[#e4e8ff] bg-white px-5 py-5 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#1c2451]">Transcript Summary</h3>
                  <span className="rounded-full bg-[#f0f3ff] px-3 py-1 text-xs font-semibold text-[#4a6cff]">AI Assist</span>
                </div>

                <textarea
                  value={joinedTranscript}
                  onChange={(event) => {
                    const value = event.target.value
                    setJoinedTranscript(value)
                    setTranscript(value.replace(/\s+/g, ' ').trim())
                  }}
                  placeholder="Edit transcript manually or add alignment notes."
                  className="mt-4 h-40 w-full resize-none rounded-xl border border-[#e4e8ff] bg-[#f8f9ff] px-4 py-3 text-sm text-[#1c2451] placeholder:text-[#9ca6d2] focus:border-[#4a6cff] focus:outline-none focus:ring-2 focus:ring-[#4a6cff]/20"
                />

                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6f7ba6]">
                    <button
                      type="button"
                      onClick={() => setChipSummary((prev) => !prev)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-3 py-1 transition',
                        chipSummary ? 'bg-[#edf1ff] font-medium text-[#1c2451]' : 'text-[#7f8ab5] hover:text-[#1c2451]'
                      )}
                    >
                      <Sparkles className="h-3 w-3" /> Summary
                    </button>
                    <button
                      type="button"
                      onClick={() => setChipKeywords((prev) => !prev)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-3 py-1 transition',
                        chipKeywords ? 'bg-[#edf1ff] font-medium text-[#1c2451]' : 'text-[#7f8ab5] hover:text-[#1c2451]'
                      )}
                    >
                      <FileAudio className="h-3 w-3" /> Keywords
                    </button>
                    <button
                      type="button"
                      onClick={() => setChipActions((prev) => !prev)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-3 py-1 transition',
                        chipActions ? 'bg-[#edf1ff] font-medium text-[#1c2451]' : 'text-[#7f8ab5] hover:text-[#1c2451]'
                      )}
                    >
                      <Bookmark className="h-3 w-3" /> Action Items
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <textarea
                      className="flex-1 min-h-[80px] resize-none rounded-xl border border-[#e4e8ff] bg-[#f8f9ff] px-4 py-3 text-sm text-[#1c2451] placeholder:text-[#9ca6d2] focus:border-[#4a6cff] focus:outline-none focus:ring-2 focus:ring-[#4a6cff]/20"
                      placeholder="Ask the assistant for alignment notes, captions, or shot lists..."
                      value={assistInput}
                      onChange={(event) => setAssistInput(event.target.value)}
                    />
                    <Button
                      onClick={handleAssist}
                      disabled={assistLoading || (!assistInput.trim() && !joinedTranscript.trim())}
                      className={cn(
                        'flex h-12 w-12 items-center justify-center rounded-full text-sm font-semibold text-white shadow-[0_14px_32px_rgba(74,108,255,0.3)] transition',
                        assistInput.trim() || joinedTranscript.trim()
                          ? 'bg-[#4a6cff] hover:bg-[#2f3fa0]'
                          : 'cursor-not-allowed bg-[#aeb9e3]'
                      )}
                    >
                      {assistLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
                    </Button>
                  </div>

                  {assistOutput ? (
                    <div className="rounded-xl border border-[#dfe5ff] bg-[#f8f9ff] p-3 text-sm text-[#1c2451] shadow-sm whitespace-pre-wrap">
                      {assistOutput}
                      <div className="mt-2 flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setJoinedTranscript(assistOutput)
                            setTranscript(assistOutput.replace(/\s+/g, ' ').trim())
                          }}
                        >
                          Replace
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setJoinedTranscript((prev) => {
                              const next = `${prev}${prev ? '\n\n' : ''}${assistOutput}`
                              setTranscript(next.replace(/\s+/g, ' ').trim())
                              return next
                            })
                          }}
                        >
                          Append
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </section>
            </div>

            <div className="w-full space-y-6 lg:w-1/2">
              <section className="rounded-2xl border border-[#e4e8ff] bg-white px-5 py-5 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#1c2451]">Segment Timeline</h3>
                  <span className="rounded-full bg-[#f0f3ff] px-3 py-1 text-xs font-semibold text-[#4a6cff]">{segments.length} Segments</span>
                </div>

                <div ref={transcriptContainerRef} className="mt-4 max-h-[360px] space-y-2 overflow-y-auto pr-1">
                  {segments.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#dfe5ff] bg-[#f8f9ff] p-6 text-center text-sm text-[#8b96c1]">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#4a6cff]">
                        <Waves className="h-5 w-5" />
                      </div>
                      <p>No segments yet. Transcribe your source to populate the timeline.</p>
                    </div>
                  ) : (
                    segments.map((segment) => (
                      <button
                        key={segment.id}
                        type="button"
                        onClick={() => scrubToSegment(segment.startSec)}
                        className="w-full rounded-xl border border-[#e4e8ff] bg-[#f8f9ff] px-4 py-3 text-left text-sm text-[#56649c] transition hover:border-[#c3cffc] hover:bg-white hover:text-[#2f3fa0]"
                      >
                        <div className="flex items-center justify-between text-xs uppercase tracking-[0.24em] text-[#8b96c1]">
                          <span>{formatTimestamp(segment.startSec)}</span>
                          <span>{formatTimestamp(segment.endSec)}</span>
                        </div>
                        <p className="mt-2 text-sm text-[#1c2451]">{segment.text}</p>
                      </button>
                    ))
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-[#e4e8ff] bg-white px-5 py-5 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#1c2451]">Transcript Export</h3>
                  <span className="rounded-full bg-[#f0f3ff] px-3 py-1 text-xs font-semibold text-[#4a6cff]">{stats.words} words</span>
                </div>

                <textarea
                  value={joinedTranscript}
                  onChange={(event) => {
                    const value = event.target.value
                    setJoinedTranscript(value)
                    setTranscript(value.replace(/\s+/g, ' ').trim())
                  }}
                  placeholder="No transcription yet."
                  className="mt-4 h-56 w-full resize-none rounded-xl border border-[#e4e8ff] bg-[#f8f9ff] px-4 py-3 text-sm leading-relaxed text-[#1c2451] placeholder:text-[#9ca6d2] focus:border-[#4a6cff] focus:outline-none focus:ring-2 focus:ring-[#4a6cff]/20"
                />

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Button
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(validatedTranscript).catch(() => undefined)
                    }}
                    className="rounded-full border border-[#dfe5ff] bg-[#f8f9ff] px-6 py-3 text-sm font-semibold text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                  >
                    Copy Transcript
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      const blob = new Blob([validatedTranscript], { type: 'text/plain;charset=utf-8' })
                      const link = document.createElement('a')
                      link.href = URL.createObjectURL(blob)
                      link.download = `cta-transcript-${Date.now()}.txt`
                      document.body.appendChild(link)
                      link.click()
                      link.remove()
                    }}
                    className="rounded-full border border-[#dfe5ff] bg-[#f8f9ff] px-6 py-3 text-sm font-semibold text-[#1c2451] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                  >
                    Export TXT
                  </Button>
                </div>
              </section>

              <section className="rounded-2xl border border-[#e4e8ff] bg-white px-5 py-5 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#1c2451]">Resources</h3>
                  <span className="text-xs uppercase tracking-[0.28em] text-[#9aa4d0]">Docs</span>
                </div>
                <div className="mt-4 space-y-3 text-sm text-[#56649c]">
                  <a
                    href="https://github.com/openai/whisper"
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-xl border border-[#e4e8ff] bg-[#f8f9ff] px-4 py-3 transition hover:border-[#c3cffc] hover:bg-white"
                  >
                    Whisper quickstart →
                  </a>
                  <a
                    href="https://ffmpeg.org/"
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-xl border border-[#e4e8ff] bg-[#f8f9ff] px-4 py-3 transition hover:border-[#c3cffc] hover:bg-white"
                  >
                    FFmpeg audio workflows →
                  </a>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>

      <aside className="relative w-[420px] shrink-0 border-l border-[#e2e7ff] bg-white text-[#1c2451]">
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-[#eef1ff] px-8 py-6">
            <h2 className="text-sm font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Insights</h2>
            <button
              type="button"
              onClick={resetSession}
              className="text-xs font-medium text-[#4a6cff] transition hover:text-[#2f3fa0]"
            >
              Reset
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-8 pb-32">
            <section className="mt-6 rounded-[24px] border border-[#d9e0ff] bg-gradient-to-br from-white via-[#f7f8ff] to-[#e8edff] px-4 py-4 shadow-[0_16px_32px_rgba(57,72,132,0.12)]">
              <div
                className="relative flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-3 text-white shadow-[0_10px_24px_rgba(41,64,132,0.22)]"
                style={{ backgroundImage: 'linear-gradient(135deg, #2d5dff 0%, #7ca4ff 100%)' }}
              >
                <div className="relative flex h-11 w-11 flex-none items-center justify-center">
                  <span
                    className="absolute inset-0 rounded-2xl bg-gradient-to-br opacity-90"
                    style={{ backgroundImage: 'linear-gradient(135deg, #2d5dff 0%, #7ca4ff 100%)' }}
                  />
                  <span className="absolute inset-0 rounded-2xl border border-white/40 shadow-[0_8px_18px_rgba(28,42,99,0.28)]" />
                  <Video className="relative h-5 w-5 text-white drop-shadow" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[0.55rem] font-semibold uppercase tracking-[0.3em] text-white/70">Current session</p>
                  <h3 className="mt-1 truncate text-base font-semibold leading-tight text-white drop-shadow-sm">
                    {videoFile?.name ?? 'Awaiting source upload'}
                  </h3>
                  <p className="mt-1 text-[0.64rem] text-white/80">{stats.words} words • {formattedDuration}</p>
                  <p className="mt-1 line-clamp-2 text-[0.62rem] text-white/75">
                    {segments.length
                      ? 'Preview segments and fine-tune offsets before rendering your mix.'
                      : 'Upload a source video, then add replacement audio to start blending.'}
                  </p>
                </div>
                <button
                  type="button"
                  className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white/25 text-white transition hover:bg-white/35"
                  onClick={() => {
                    transcriptContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  aria-label="Scroll to top"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-6 grid gap-3">
                <div className="flex items-center justify-between rounded-xl border border-white/40 bg-white/40 px-4 py-3 text-sm text-white">
                  <div>
                    <p className="text-xs uppercase tracking-[0.28em] text-white/80">Words</p>
                    <p className="text-base font-semibold">{stats.words}</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/30">
                    <FileAudio className="h-5 w-5" />
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-white/40 bg-white/40 px-4 py-3 text-sm text-white">
                  <div>
                    <p className="text-xs uppercase tracking-[0.28em] text-white/80">Characters</p>
                    <p className="text-base font-semibold">{stats.chars}</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/30">
                    <Waves className="h-5 w-5" />
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-white/40 bg-white/40 px-4 py-3 text-sm text-white">
                  <div>
                    <p className="text-xs uppercase tracking-[0.28em] text-white/80">Segments</p>
                    <p className="text-base font-semibold">{stats.segments}</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/30">
                    <Sparkles className="h-5 w-5" />
                  </div>
                </div>
              </div>
            </section>

            <section className="mt-6 rounded-2xl border border-[#e4e8ff] bg-white px-5 py-5 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#1c2451]">Render Checklist</h3>
                <span className="text-xs uppercase tracking-[0.28em] text-[#9aa4d0]">Prep</span>
              </div>
              <ul className="mt-4 space-y-3 text-sm text-[#56649c]">
                <li className="flex items-start gap-3">
                  <span className="mt-1 inline-flex h-2 w-2 flex-none rounded-full bg-[#4a6cff]" />
                  <span>Confirm Whisper transcript looks clean and segments match the footage.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-1 inline-flex h-2 w-2 flex-none rounded-full bg-[#4a6cff]" />
                  <span>Preview the replacement audio and adjust the offset slider if lipsync drifts.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-1 inline-flex h-2 w-2 flex-none rounded-full bg-[#4a6cff]" />
                  <span>Hit “Render Replacement” and download once processing completes.</span>
                </li>
              </ul>
            </section>

            <section className="mt-6 rounded-2xl border border-[#e4e8ff] bg-white px-5 py-5 shadow-[0_18px_42px_rgba(65,82,132,0.08)]">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#1c2451]">Quick Tips</h3>
                <span className="text-xs uppercase tracking-[0.28em] text-[#9aa4d0]">Guide</span>
              </div>
              <div className="mt-4 space-y-3 text-sm text-[#56649c]">
                <p className="rounded-xl border border-[#e4e8ff] bg-[#f8f9ff] px-4 py-3">
                  <strong className="font-semibold text-[#1c2451]">Normalize audio before upload.</strong> Balanced levels speed up rendering and reduce clipping artifacts.
                </p>
                <p className="rounded-xl border border-[#e4e8ff] bg-[#f8f9ff] px-4 py-3">
                  Keep the replacement track close in length to the original to minimize offset drift.
                </p>
                <p className="rounded-xl border border-[#e4e8ff] bg-[#f8f9ff] px-4 py-3">
                  Export transcripts for captions or notes once you’re happy with the mix.
                </p>
              </div>
            </section>
          </div>
        </div>
      </aside>
    </div>
  )
}

