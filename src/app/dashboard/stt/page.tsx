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
  Download,
  FileAudio,
  Loader2,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Upload,
  Wand2,
  Waves,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

const ACCEPTED_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/flac',
  'audio/x-flac',
  'audio/ogg',
  'video/mp4',
  'video/x-matroska',
]

const MAX_FILE_SIZE_MB = 200

type RemotePreview =
  | { kind: 'youtube'; embedUrl: string; isShort: boolean }
  | { kind: 'tiktokResolved'; videoUrl: string; source: 'tiktok' | 'unknown' }
  | { kind: 'tiktokEmbed'; embedUrl: string }
  | { kind: 'external'; host: string | null }

function getYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()

    if (host.includes('youtube.com')) {
      const pathParts = parsed.pathname.split('/').filter(Boolean)

      if (pathParts[0] === 'shorts' && pathParts[1]) {
        return pathParts[1]
      }

      if (pathParts[0] === 'live' && pathParts[1]) {
        return pathParts[1]
      }

      const v = parsed.searchParams.get('v')
      if (v && v.length > 0) {
        return v
      }

      return null
    }

    if (host.includes('youtu.be')) {
      const parts = parsed.pathname.split('/').filter(Boolean)
      return parts[0] ?? null
    }
  } catch {
    return null
  }

  return null
}

function getTikTokVideoId(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (!parsed.hostname.toLowerCase().includes('tiktok')) return null
    const segments = parsed.pathname.split('/').filter(Boolean)
    const videoIndex = segments.findIndex((segment) => segment === 'video')
    if (videoIndex !== -1 && segments[videoIndex + 1]) {
      return segments[videoIndex + 1]
    }
    if (segments.length > 0) {
      return segments[segments.length - 1]
    }
  } catch {
    return null
  }
  return null
}

function getUrlHost(url: string): string | null {
  try {
    return new URL(url).hostname
  } catch {
    return null
  }
}

export default function STTPage() {
  const [status, setStatus] = useState<'Idle' | 'Uploading' | 'Transcribing' | 'Success' | 'Error'>(
    'Idle'
  )
  const [error, setError] = useState<string | null>(null)
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [sttUrl, setSttUrl] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [segments, setSegments] = useState<
    { id: string; startSec: number; endSec: number; text: string }[]
  >([])
  const [language, setLanguage] = useState('auto')
  const [model, setModel] = useState('base')
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.4)
  const [autoParagraph, setAutoParagraph] = useState(true)
  const [joinedTranscript, setJoinedTranscript] = useState('')
  const [assistInput, setAssistInput] = useState('')
  const [assistOutput, setAssistOutput] = useState('')
  const [assistLoading, setAssistLoading] = useState(false)
  const [chipSummary, setChipSummary] = useState(false)
  const [chipKeywords, setChipKeywords] = useState(false)
  const [chipActions, setChipActions] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const transcriptContainerRef = useRef<HTMLDivElement | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const recordedChunksRef = useRef<Blob[]>([])
  const [remotePreview, setRemotePreview] = useState<RemotePreview | null>(null)
  const [isResolvingRemote, setIsResolvingRemote] = useState(false)
  const [resolveError, setResolveError] = useState<string | null>(null)
  const [remoteSourceUrl, setRemoteSourceUrl] = useState<string | null>(null)
  const uploadInputRef = useRef<HTMLInputElement | null>(null)
  const [localPreviewOrientation, setLocalPreviewOrientation] = useState<'landscape' | 'portrait' | null>(null)
  const [localPreviewSize, setLocalPreviewSize] = useState<{ width: number; height: number } | null>(null)

  const hasLocalPreview = Boolean(audioUrl && audioFile)
  const hasRemotePreview = Boolean(remotePreview)
  const hasPreview = hasLocalPreview || hasRemotePreview

  const formattedDuration = useMemo(() => {
    if (!segments.length) return '0:00'
    const endSec = segments[segments.length - 1]?.endSec ?? 0
    const minutes = Math.floor(endSec / 60)
    const seconds = Math.floor(endSec % 60)
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
  }, [segments])

  const validatedTranscript = useMemo(() => {
    if (!joinedTranscript.trim()) return 'No transcription yet.'
    return joinedTranscript.trim()
  }, [joinedTranscript])

  const handleFileSelection = useCallback((file: File | null) => {
    if (!file) {
      setAudioFile(null)
      setAudioUrl(null)
      setRemoteSourceUrl(null)
      setRemotePreview(null)
      setIsResolvingRemote(false)
      setResolveError(null)
      setLocalPreviewOrientation(null)
      setLocalPreviewSize(null)
      return
    }

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Unsupported file type. Please upload MP3, WAV, FLAC, OGG, MP4, or MKV.')
      setAudioFile(null)
      setAudioUrl(null)
      return
    }

    const sizeMb = file.size / (1024 * 1024)
    if (sizeMb > MAX_FILE_SIZE_MB) {
      setError(`File too large. Keep uploads under ${MAX_FILE_SIZE_MB}MB`)
      setAudioFile(null)
      setAudioUrl(null)
      return
    }

    setError(null)
    setAudioFile(file)

    if (audioUrl) URL.revokeObjectURL(audioUrl)
    setAudioUrl(URL.createObjectURL(file))
    setLocalPreviewOrientation(null)
    setLocalPreviewSize(null)
    setRemoteSourceUrl(null)
    setRemotePreview(null)
    setIsResolvingRemote(false)
    setResolveError(null)
    if (uploadInputRef.current) {
      uploadInputRef.current.value = ''
    }
  }, [audioUrl])

  const onDrop: React.DragEventHandler<HTMLDivElement> = useCallback(
    (event) => {
      event.preventDefault()
      const file = event.dataTransfer.files?.[0] ?? null
      handleFileSelection(file)
    },
    [handleFileSelection]
  )

  const onInputChange: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    const file = event.target.files?.[0] ?? null
    handleFileSelection(file)
  }

  const resetSession = useCallback(() => {
    setAudioFile(null)
    setAudioUrl(null)
    setTranscript('')
    setSegments([])
    setJoinedTranscript('')
    setStatus('Idle')
    setError(null)
    setSttUrl('')
    setRemotePreview(null)
    setRemoteSourceUrl(null)
    setIsResolvingRemote(false)
    setResolveError(null)
    setLocalPreviewOrientation(null)
    setLocalPreviewSize(null)
    if (audioUrl) URL.revokeObjectURL(audioUrl)
    if (uploadInputRef.current) {
      uploadInputRef.current.value = ''
    }
  }, [audioUrl])

  const scrollTranscriptIntoView = useCallback(() => {
    const el = transcriptContainerRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    if (!segments.length) return
    scrollTranscriptIntoView()
  }, [segments, scrollTranscriptIntoView])

  const joinSegments = useCallback(
    (list: { startSec: number; endSec: number; text: string }[], paragraph: boolean) => {
      if (!list.length) return ''
      if (!paragraph) {
        return list.map((seg) => seg.text.trim()).join(' ').replace(/\s+/g, ' ').trim()
      }

      const chunks: string[] = []
      let current: string[] = []
      let prevEnd = list[0]?.endSec ?? 0

      list.forEach((seg) => {
        const gap = seg.startSec - prevEnd
        if (gap > 2 && current.length) {
          chunks.push(current.join(' ').trim())
          current = []
        }
        current.push(seg.text.trim())
        prevEnd = seg.endSec
      })

      if (current.length) chunks.push(current.join(' ').trim())
      return chunks.join('\n\n').trim()
    },
    []
  )

  useEffect(() => {
    setJoinedTranscript(joinSegments(segments, autoParagraph))
  }, [segments, autoParagraph, joinSegments])

  const updateSegmentsWithThreshold = useCallback(
    (raw: { startSec: number; endSec: number; text: string; confidence?: number }[]) => {
      const filtered = raw.filter((seg) => {
        const conf = typeof seg.confidence === 'number' ? seg.confidence : 1
        return conf >= confidenceThreshold
      })

      const deduped: { id: string; startSec: number; endSec: number; text: string }[] = []
      const seen = new Set<string>()

      filtered.forEach((seg) => {
        const key = `${seg.startSec.toFixed(2)}-${seg.endSec.toFixed(2)}-${seg.text}`
        if (seen.has(key)) return
        seen.add(key)
        deduped.push({ id: key, startSec: seg.startSec, endSec: seg.endSec, text: seg.text })
      })

      deduped.sort((a, b) => a.startSec - b.startSec)
      setSegments(deduped)
      setTranscript(deduped.map((seg) => seg.text).join(' ').replace(/\s+/g, ' ').trim())
    },
    [confidenceThreshold]
  )

  const handleLoadLink = useCallback(async () => {
    const trimmed = sttUrl.trim()
    if (!trimmed) {
      setError('Paste a video URL first.')
      return
    }

    setError(null)
    setResolveError(null)
    setIsResolvingRemote(true)
    setRemotePreview(null)
    setRemoteSourceUrl(null)

    if (audioUrl) URL.revokeObjectURL(audioUrl)
    setAudioUrl(null)
    setAudioFile(null)

    try {
      const youtubeId = getYouTubeVideoId(trimmed)
      if (youtubeId) {
        const isShort = trimmed.toLowerCase().includes('/shorts/')
        setRemotePreview({
          kind: 'youtube',
          embedUrl: `https://www.youtube.com/embed/${youtubeId}?rel=0&modestbranding=1`,
          isShort,
        })
        setRemoteSourceUrl(trimmed)
        return
      }

      const tiktokId = getTikTokVideoId(trimmed)
      if (tiktokId) {
        try {
          const previewResponse = await fetch('/api/resolve-video', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: trimmed }),
          })

          const previewData = await previewResponse.json().catch(() => null)

          if (previewResponse.ok && previewData?.success && previewData.playbackUrl) {
            setRemotePreview({
              kind: 'tiktokResolved',
              videoUrl: previewData.playbackUrl,
              source: previewData.source ?? 'tiktok',
            })
          } else {
            if (previewData?.message) {
              setResolveError(previewData.message)
            }
            setRemotePreview({
              kind: 'tiktokEmbed',
              embedUrl: `https://www.tiktok.com/embed/v2/${tiktokId}`,
            })
          }
        } catch (previewErr) {
          console.warn('Failed to resolve TikTok preview for STT link', previewErr)
          setResolveError('Unable to load a clean TikTok preview. Showing the standard player instead.')
          setRemotePreview({
            kind: 'tiktokEmbed',
            embedUrl: `https://www.tiktok.com/embed/v2/${tiktokId}`,
          })
        }

        setRemoteSourceUrl(trimmed)
        return
      }

      setRemotePreview({ kind: 'external', host: getUrlHost(trimmed) })
      setRemoteSourceUrl(trimmed)
    } catch (err) {
      console.error('[STT] Load link error:', err)
      setError(err instanceof Error ? err.message : 'Failed to load link. Try again.')
    } finally {
      setIsResolvingRemote(false)
    }
  }, [audioUrl, sttUrl])

  const transcribe = useCallback(async () => {
    const hasFile = !!audioFile
    const hasRemote = !!remoteSourceUrl

    if (!hasFile && !hasRemote) {
      setError('Upload a file or load a link first.')
      return
    }

    setStatus(hasFile ? 'Uploading' : 'Transcribing')
    setError(null)
    setSegments([])
    setTranscript('')
    setJoinedTranscript('')

    try {
      if (hasFile && audioFile) {
        const form = new FormData()
        form.append('audio', audioFile)
        form.append('language', language)
        form.append('model', model)

        const response = await fetch('/api/stt', {
          method: 'POST',
          body: form,
        })

        if (!response.ok) {
          throw new Error(await response.text())
        }

        const payload = (await response.json()) as {
          success: boolean
          segments: { startSec: number; endSec: number; text: string }[]
          transcript: string
          language: string | null
          model: string
          stderr?: string
        }

        if (!payload.success) {
          throw new Error('Transcription failed. Please retry.')
        }

        updateSegmentsWithThreshold(payload.segments ?? [])
        setTranscript(payload.transcript ?? '')
        setStatus('Success')
        return
      }

      if (hasRemote && remoteSourceUrl) {
        const response = await fetch('/api/stt-from-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: remoteSourceUrl, language, model }),
        })

        if (!response.ok) {
          throw new Error(await response.text())
        }

        const payload = (await response.json()) as {
          success: boolean
          segments: { startSec: number; endSec: number; text: string }[]
          transcript: string
          language: string | null
          model: string
          message?: string
        }

        if (!payload.success) {
          throw new Error(payload.message || 'Transcription failed. Please retry.')
        }

        updateSegmentsWithThreshold(payload.segments ?? [])
        setTranscript(payload.transcript ?? '')
        setStatus('Success')
        return
      }
    } catch (err) {
      console.error('[STT] Transcribe error:', err)
      setError(err instanceof Error ? err.message : 'Failed to transcribe audio. Try again.')
      setStatus('Error')
    }
  }, [audioFile, remoteSourceUrl, language, model, updateSegmentsWithThreshold])

  useEffect(() => {
    if (!segments.length) return
    const filtered = segments.filter((seg) => seg.text.trim().length > 0)
    setTranscript(joinSegments(filtered, false))
    setJoinedTranscript(joinSegments(filtered, autoParagraph))
  }, [segments, autoParagraph, joinSegments])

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

      const prompt = assistInput.trim() || 'Summarize this transcription.'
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
  }, [assistInput, joinedTranscript, chipSummary, chipKeywords, chipActions])

  const toggleRecording = useCallback(async () => {
    if (isRecording) {
      recorderRef.current?.stop()
      setIsRecording(false)
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      recorderRef.current = recorder
      recordedChunksRef.current = []

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordedChunksRef.current.push(event.data)
      }

      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' })
        const file = new File([blob], `recording-${Date.now()}.webm`, { type: 'audio/webm' })
        handleFileSelection(file)
        stream.getTracks().forEach((track) => track.stop())
      }

      recorder.start()
      setIsRecording(true)
    } catch (err) {
      console.error('Failed to start recording:', err)
      setError('Could not access microphone. Check permissions and try again.')
    }
  }, [handleFileSelection, isRecording])

  useEffect(() => {
    return () => {
      recorderRef.current?.stop()
      recorderRef.current = null
      recordedChunksRef.current = []
      if (audioUrl) URL.revokeObjectURL(audioUrl)
    }
  }, [audioUrl])

  const scrubToSegment = useCallback((startSec: number) => {
    const audio = audioRef.current
    if (!audio) return
    audio.currentTime = startSec
    audio.play().catch(() => {})
  }, [])

  const formatTimestamp = useCallback((seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }, [])

  const stats = useMemo(() => {
    const words = transcript.trim() ? transcript.trim().split(/\s+/).length : 0
    const chars = transcript.length
    const segmentsCount = segments.length
    return { words, chars, segments: segmentsCount }
  }, [transcript, segments])

  const statusBadgeClass = useMemo(() => {
    if (status === 'Error') return 'bg-[#ffe5e5] text-[#d74c4c]'
    if (status === 'Transcribing' || status === 'Uploading') return 'bg-[#ecf0ff] text-[#4a6cff]'
    if (status === 'Success') return 'bg-[#e8f8f0] text-[#2f9c74]'
    return 'bg-white/25 text-[#243292]'
  }, [status])

  const languageLabel = useMemo(() => {
    const labels: Record<string, string> = {
      auto: 'Auto Detect',
      en: 'English',
      es: 'Spanish',
      fr: 'French',
      de: 'German',
      pt: 'Portuguese',
      it: 'Italian',
      nl: 'Dutch',
      ja: 'Japanese',
    }
    if (language in labels) return labels[language]
    return language ? language.toUpperCase() : 'Auto Detect'
  }, [language])

  const modelLabel = useMemo(() => {
    const labels: Record<string, string> = {
      tiny: 'Whisper Tiny',
      base: 'Whisper Base',
      small: 'Whisper Small',
      medium: 'Whisper Medium',
      large: 'Whisper Large',
    }
    return labels[model] ?? model
  }, [model])

  const sourceSummary = useMemo(() => {
    if (hasLocalPreview && audioFile) {
      return {
        title: audioFile.name,
        subtitle: `${(audioFile.size / (1024 * 1024)).toFixed(1)} MB · Local upload`,
        chip: 'Local file',
        icon: FileAudio,
        gradient: 'linear-gradient(135deg, #10b981 0%, #34d399 100%)',
      }
    }

    if (remotePreview) {
      const hostLabel = remotePreview.kind === 'youtube'
        ? 'YouTube'
        : remotePreview.kind === 'tiktokResolved' || remotePreview.kind === 'tiktokEmbed'
          ? 'TikTok'
          : remotePreview.host ?? 'External source'

      return {
        title: hostLabel,
        subtitle: (remoteSourceUrl ?? sttUrl) || 'Remote media loaded',
        chip: 'Remote link',
        icon: ArrowUp,
        gradient: 'linear-gradient(135deg, #4a6cff 0%, #7b8dff 100%)',
      }
    }

    return {
      title: 'No media selected',
      subtitle: 'Drop a file or paste a link to get started.',
      chip: 'Idle',
      icon: BadgeInfo,
      gradient: 'linear-gradient(135deg, #9aa4d0 0%, #bcc4e8 100%)',
    }
  }, [hasLocalPreview, audioFile, remotePreview, remoteSourceUrl, sttUrl])

  const SourceIcon = sourceSummary.icon ?? BadgeInfo

  const handleExportTranscript = useCallback(() => {
    if (segments.length === 0) return
    const blob = new Blob([validatedTranscript], { type: 'text/plain;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `transcript-${Date.now()}.txt`
    document.body.appendChild(link)
    link.click()
    link.remove()
  }, [segments.length, validatedTranscript])

  const handleClearLocalPreview = useCallback(() => {
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl)
    }
    setAudioUrl(null)
    setAudioFile(null)
    setLocalPreviewOrientation(null)
    setLocalPreviewSize(null)
  }, [audioUrl])

  const handleClearRemotePreview = useCallback(() => {
    setRemotePreview(null)
    setRemoteSourceUrl(null)
    setResolveError(null)
    setSttUrl('')
  }, [])

  const previewCard = useMemo(() => {
    if (!hasPreview) return null

    if (hasLocalPreview && audioFile && audioUrl) {
      return (
        <div className="flex flex-col items-center gap-3 text-center">
          <div className={`w-full mx-auto ${localPreviewOrientation === 'portrait' ? 'max-w-[220px]' : 'max-w-3xl sm:max-w-4xl'}`}>
            <div
              className={cn(
                'relative inline-block w-full overflow-hidden rounded-2xl shadow-md',
                audioFile.type.startsWith('video/')
                  ? localPreviewOrientation === 'portrait'
                    ? 'aspect-[9/16]'
                    : 'aspect-video'
                  : 'bg-white'
              )}
              style={audioFile.type.startsWith('video/') && localPreviewSize ? { aspectRatio: `${localPreviewSize.width}/${localPreviewSize.height}` } : undefined}
            >
              {audioFile.type.startsWith('video/') ? (
                <video
                  src={audioUrl ?? undefined}
                  className="h-full w-full object-contain"
                  controls
                  onLoadedMetadata={(event) => {
                    const media = event.currentTarget
                    if (media.videoWidth && media.videoHeight) {
                      const width = media.videoWidth
                      const height = media.videoHeight
                      setLocalPreviewSize({ width, height })
                      setLocalPreviewOrientation(width >= height ? 'landscape' : 'portrait')
                    }
                  }}
                />
              ) : (
                <audio controls src={audioUrl ?? undefined} className="h-full w-full" />
              )}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 text-xs text-[#7d89b8]">
              <div className="min-w-0 text-left">
                <p className="font-medium text-[#1c2451] truncate">{audioFile.name}</p>
                <p className="text-[11px]">{(audioFile.size / (1024 * 1024)).toFixed(2)} MB · Local preview only</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  handleClearLocalPreview()
                  setLocalPreviewOrientation(null)
                  setLocalPreviewSize(null)
                  if (uploadInputRef.current) {
                    uploadInputRef.current.value = ''
                  }
                }}
                className="ml-2 inline-flex h-9 w-9 items-center justify-center rounded-full text-base font-semibold text-[#5d6aa3] transition hover:bg-[#eef1ff] hover:text-[#1c2451]"
                aria-label="Clear uploaded media"
              >
                ×
              </button>
            </div>
          </div>
        </div>
      )
    }

    if (remotePreview) {
      const displayUrl = remoteSourceUrl ?? sttUrl
      const infoFooter = (
        <div className="mt-4 flex items-center justify-between gap-3 text-xs text-[#64709a]">
          <div className="min-w-0 text-left">
            <p className="font-medium text-[#1c2451]">
              {remotePreview.kind === 'youtube'
                ? 'YouTube video loaded'
                : remotePreview.kind === 'tiktokResolved' || remotePreview.kind === 'tiktokEmbed'
                  ? 'TikTok video loaded'
                  : `Link loaded from ${remotePreview.host ?? 'external site'}`}
            </p>
            <p className="truncate text-[11px] text-[#64709a]">{displayUrl}</p>
            {resolveError ? <p className="mt-1 text-[11px] text-[#c83636]">{resolveError}</p> : null}
          </div>
          <button
            type="button"
            onClick={handleClearRemotePreview}
            className="ml-2 inline-flex h-8 w-8 items-center justify-center rounded-full text-sm text-[#5d6aa3] transition hover:bg-[#eef1ff] hover:text-[#1c2451]"
            aria-label="Clear remote media"
          >
            ×
          </button>
        </div>
      )

      if (remotePreview.kind === 'youtube') {
        return (
          <div className="flex flex-col items-center gap-3 text-center">
            <div className={`w-full mx-auto ${remotePreview.isShort ? 'max-w-[220px]' : 'max-w-3xl sm:max-w-4xl'}`}>
              <div className={`relative inline-block w-full overflow-hidden rounded-2xl shadow-md ${remotePreview.isShort ? 'aspect-[9/16]' : 'aspect-video'}`}>
                <iframe
                  src={remotePreview.embedUrl}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  title="YouTube preview"
                />
              </div>
              {infoFooter}
            </div>
          </div>
        )
      }

      if (remotePreview.kind === 'tiktokResolved') {
        return (
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="w-full mx-auto max-w-[220px]">
              <div className="relative inline-block w-full overflow-hidden rounded-2xl shadow-md aspect-[9/16] bg-black">
                <video src={remotePreview.videoUrl} className="h-full w-full object-contain" controls playsInline />
              </div>
              {infoFooter}
            </div>
          </div>
        )
      }

      if (remotePreview.kind === 'tiktokEmbed') {
        return (
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="w-full mx-auto max-w-[220px]">
              <div className="relative inline-block w-full overflow-hidden rounded-2xl shadow-md aspect-[9/16] bg-black">
                <iframe
                  src={remotePreview.embedUrl}
                  className="h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  scrolling="no"
                  title="TikTok preview"
                />
              </div>
              {infoFooter}
            </div>
          </div>
        )
      }

      return (
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-full mx-auto max-w-md">
            <div className="rounded-2xl border border-[#e5e9ff] bg-white px-4 py-4 text-xs text-[#64709a]">
              <p className="mb-1 text-[11px] font-semibold text-[#1c2451]">Link loaded from {remotePreview.host ?? 'external site'}</p>
              <p className="break-all text-[11px]">{displayUrl}</p>
              <p className="mt-2 text-[11px] text-[#7d89b8]">We’ll fetch this media when you start transcription.</p>
            </div>
            {infoFooter}
          </div>
        </div>
      )
    }

    return null
  }, [hasPreview, hasLocalPreview, audioFile, audioUrl, localPreviewOrientation, localPreviewSize, remotePreview, remoteSourceUrl, sttUrl, resolveError, handleClearLocalPreview, handleClearRemotePreview])

  return (
    <div className="relative flex h-screen min-h-screen overflow-hidden bg-[#f7f8ff] text-[#1c2451]">
      <div className="flex flex-1 min-h-0 flex-col overflow-hidden px-10 pb-32 pt-12">
        <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Speech Studio</p>
            <h1 className="mt-3 text-3xl font-semibold text-[#1c2451]">Speech to Text</h1>
            <p className="mt-3 max-w-2xl text-sm text-[#64709a]">
              Upload or record audio, then convert it into accurate transcripts powered by local Whisper inference. Use the advanced tools to generate summaries, keywords, and action items instantly.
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

        <div className="mt-0 flex flex-col rounded-[26px] border border-[#e2e7ff] bg-white shadow-[0_24px_60px_rgba(74,96,144,0.12)]">
          <section className="flex flex-col px-8 py-1">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-[#1c2451]">Audio workspace</h2>
                <p className="mt-1 text-sm text-[#66739e]">Drop media, trim segments, and transcribe with precision playback controls.</p>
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
                  <span>Language:</span>
                  <span className="rounded-full bg-[#f0f3ff] px-3 py-1 font-semibold text-[#243292]">
                    {language === 'auto' ? 'Auto' : language.toUpperCase()}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span>Model:</span>
                  <span className="rounded-full bg-[#f0f3ff] px-3 py-1 font-semibold text-[#243292]">{model}</span>
                </div>
              </div>
            </div>

            <div className="mt-6 w-full max-w-5xl">
              <Card className="rounded-[28px] border border-[#d9e4ff] bg-white/95 shadow-[0_18px_44px_rgba(64,86,148,0.16)]">
                <CardContent className="pt-8">
                  <div
                    className={cn(
                      'relative overflow-hidden rounded-[24px] border-2 border-dashed border-[#cbd5ff] bg-gradient-to-b from-[#f9faff] via-white to-[#f5f7ff] p-4 text-center transition-colors sm:p-5',
                      hasPreview ? 'cursor-default' : 'cursor-pointer hover:border-[#b9c6ff] hover:shadow-[0_20px_36px_rgba(82,105,170,0.12)]'
                    )}
                    onDrop={(event) => {
                      event.preventDefault()
                      if (hasPreview) return
                      const file = event.dataTransfer.files?.[0] ?? null
                      handleFileSelection(file)
                    }}
                    onDragOver={(event) => {
                      if (hasPreview) return
                      event.preventDefault()
                      event.dataTransfer.dropEffect = 'copy'
                    }}
                    onClick={() => {
                      if (hasPreview) return
                      uploadInputRef.current?.click()
                    }}
                  >
                    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-3">
                      {hasPreview ? (
                        <div className="w-full mb-2">{previewCard}</div>
                      ) : (
                        <>
                          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#d7e1ff] bg-white shadow-[0_16px_34px_rgba(74,108,255,0.18)]">
                            <Upload className="h-8 w-8 text-[#4a6cff]" />
                          </div>
                          <div className="space-y-1.5 text-center">
                            <h3 className="text-lg font-semibold text-[#1c2451]">Upload your audio or paste a link</h3>
                            <p className="text-sm text-[#6f7ba6]">
                              Drag & drop a file here, or use the link field below. Perfect for podcasts, interviews, and commentary clips.
                            </p>
                          </div>

                          <span className="inline-flex items-center gap-2 rounded-full border border-[#e1e7ff] bg-white px-4 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-[#3a54c5] shadow-[0_6px_14px_rgba(58,84,197,0.14)]">
                            MP3, WAV, FLAC, OGG, MP4 · Max {MAX_FILE_SIZE_MB}MB
                          </span>

                          <div className="w-full space-y-1 text-left">
                            <p className="text-sm font-semibold text-[#1c2451]">Paste media link (YouTube Shorts, TikTok, direct URLs)</p>
                          </div>

                          <div
                            className="mx-auto flex w-full max-w-lg flex-col gap-3 sm:flex-row sm:items-center"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <div className="flex flex-1 items-center rounded-full border border-[#dbe1ff] bg-white px-3 py-2 shadow-[0_10px_26px_rgba(64,86,148,0.08)]">
                              <input
                                type="url"
                                value={sttUrl}
                                onChange={(event) => setSttUrl(event.target.value)}
                                placeholder="https://youtube.com/watch?v=... or any media link"
                                className="w-full rounded-full bg-transparent px-2 text-sm text-[#1c2451] outline-none placeholder:text-[#a4aed6]"
                              />
                              <Button
                                type="button"
                                size="sm"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  handleLoadLink()
                                }}
                                disabled={isResolvingRemote || !sttUrl.trim()}
                                className="ml-2 inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#3a71ff] to-[#5f8cff] px-5 text-xs font-semibold uppercase tracking-[0.22em] text-white shadow-[0_12px_24px_rgba(74,108,255,0.24)] transition hover:brightness-110 disabled:cursor-not-allowed"
                              >
                                {isResolvingRemote ? (
                                  <span className="flex items-center gap-2">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading
                                  </span>
                                ) : (
                                  'Load link'
                                )}
                              </Button>
                            </div>
                          </div>

                          {resolveError ? <p className="w-full text-left text-xs text-[#c83636]">{resolveError}</p> : null}

                          <Button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              uploadInputRef.current?.click()
                            }}
                            className="mt-1 inline-flex w-full max-w-xs items-center justify-center rounded-full bg-gradient-to-r from-[#316bff] via-[#4f81ff] to-[#7197ff] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_18px_32px_rgba(63,97,255,0.28)] transition hover:brightness-110"
                          >
                            <Upload className="mr-2 h-4 w-4" /> Upload audio/video file
                          </Button>

                          <p className="text-xs text-[#95a1cf]">You can also drag & drop a file anywhere inside this box.</p>
                        </>
                      )}
                    </div>

                    <input
                      ref={uploadInputRef}
                      type="file"
                      accept={ACCEPTED_TYPES.join(',')}
                      onChange={onInputChange}
                      className="hidden"
                    />
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                type="button"
                onClick={toggleRecording}
                variant={isRecording ? 'destructive' : 'outline'}
                className={cn(
                  'rounded-full px-5 py-2 text-sm font-semibold transition',
                  isRecording ? 'bg-[#ffefef] text-[#c23a3a]' : 'border-[#dfe5ff] text-[#1c2451] hover:border-[#4a6cff] hover:text-[#2f3fa0]'
                )}
              >
                {isRecording ? (
                  <span className="flex items-center gap-2">
                    <Pause className="h-4 w-4" /> Stop recording
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Mic className="h-4 w-4" /> Record microphone
                  </span>
                )}
              </Button>

              <Button
                type="button"
                onClick={transcribe}
                disabled={!hasPreview || status === 'Uploading' || status === 'Transcribing'}
                className="rounded-full bg-[#4a6cff] px-6 py-2 text-sm font-semibold text-white transition hover:bg-[#3b57d9] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {status === 'Uploading' || status === 'Transcribing' ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {status === 'Uploading' ? 'Uploading…' : 'Transcribing…'}
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Waves className="h-4 w-4" /> Transcribe audio
                  </span>
                )}
              </Button>

              <Button
                type="button"
                variant="ghost"
                onClick={resetSession}
                className="rounded-full px-4 py-2 text-sm font-semibold text-[#4a6cff] hover:bg-transparent hover:text-[#2f3fa0]"
              >
                Reset
              </Button>
            </div>

          </section>
        </div>
      </div>
      <aside className="relative w-[420px] shrink-0 border-l border-[#e2e7ff] bg-white text-[#1c2451]">
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-[#eef1ff] px-8 py-6">
            <h2 className="text-sm font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Timeline</h2>
            <div className="flex items-center gap-3">
              <Button
                type="button"
                size="sm"
                onClick={handleExportTranscript}
                disabled={segments.length === 0}
                className="rounded-full bg-gradient-to-r from-[#4a6cff] via-[#5f7cff] to-[#7391ff] px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-white shadow-[0_12px_26px_rgba(74,108,255,0.25)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="mr-2 h-3 w-3" /> Export
              </Button>
              <button
                type="button"
                onClick={resetSession}
                className="text-xs font-semibold text-[#4a6cff] transition hover:text-[#2f3fa0]"
              >
                Reset
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-8 pb-32">
            {segments.length === 0 ? (
              <div className="mt-10 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#dfe5ff] bg-[#f8f9ff] p-8 text-center text-sm text-[#7d89b8]">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#4a6cff] shadow-sm">
                  <Waves className="h-6 w-6" />
                </div>
                <p>No transcript yet. Run transcription to populate the timeline.</p>
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                {segments.map((segment, index) => {
                  const startLabel = formatTimestamp(segment.startSec)
                  const endLabel = formatTimestamp(segment.endSec)
                  return (
                    <button
                      key={segment.id}
                      type="button"
                      onClick={() => scrubToSegment(segment.startSec)}
                      className="group w-full rounded-2xl border border-[#e2e7ff] bg-gradient-to-br from-white via-[#f9faff] to-[#eef2ff] p-4 text-left shadow-[0_16px_34px_rgba(64,86,148,0.08)] transition hover:border-[#c3ccff] hover:shadow-[0_20px_44px_rgba(74,96,168,0.16)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-semibold uppercase tracking-[0.24em] text-[#7e89c4]">
                        <span className="inline-flex items-center gap-2 text-[#4453a6]">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-r from-[#4a6cff] to-[#6b85ff] text-[0.7rem] font-bold text-white shadow-[0_8px_20px_rgba(74,108,255,0.25)]">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span>{startLabel}</span>
                        </span>
                        <span className="text-[#5c6bb5]">{endLabel}</span>
                      </div>
                      <p className="mt-3 text-sm leading-relaxed text-[#253068] group-hover:text-[#1a2254]">
                        {segment.text}
                      </p>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  )
}
