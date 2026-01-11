'use client'

import { useState, useRef, useEffect, useMemo } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { 
  Play, Pause, SkipBack, SkipForward, Volume2, 
  Settings, Edit3, Mic, Type, Zap, CircleDot, 
  ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Save, Download, Sparkles, MessageSquare,
  Scissors, RotateCw, ZoomIn, Volume, Laugh, Clock,
  Palette, Eye, Music, Move, Loader2, Upload, Plug, Image,
  Subtitles, FileText, Layers, Shapes, BadgeCheck, LayoutDashboard, Gauge
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useRouter, useParams, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import Timeline from '@/components/editor/Timeline'
import { db } from '@/lib/firebase'
import { collection, doc, addDoc, setDoc, serverTimestamp, onSnapshot } from 'firebase/firestore'
import { toast } from 'sonner'
import type { ProjectData, TranscriptSegment, SuggestedClip } from '@/types'

interface TimelineEffect {
  id: string
  type: string
  timestamp: number
  duration?: number
  properties: Record<string, unknown>
}

type RightSidebarTab =
  | 'basic'
  | 'background'
  | 'smartTools'
  | 'audio'
  | 'animate'
  | 'speed'

const rightSidebarTabs: { id: RightSidebarTab; label: string; icon: LucideIcon }[] = [
  { id: 'basic', label: 'Basic', icon: LayoutDashboard },
  { id: 'background', label: 'Background', icon: Image },
  { id: 'smartTools', label: 'Smart Tools', icon: Sparkles },
  { id: 'audio', label: 'Audio', icon: Music },
  { id: 'animate', label: 'Animate', icon: Move },
  { id: 'speed', label: 'Speed', icon: Gauge },
]

const rightPanelMeta: Record<RightSidebarTab, { title: string; subtitle: string }> = {
  basic: { title: 'Basic Controls', subtitle: 'Essential adjustments' },
  background: { title: 'Background Tools', subtitle: 'Backdrop and style' },
  smartTools: { title: 'Smart Controls', subtitle: 'AI-powered toolkit' },
  audio: { title: 'Audio Controls', subtitle: 'Mix, balance, enhance' },
  animate: { title: 'Animation Tools', subtitle: 'Motion & keyframes' },
  speed: { title: 'Speed Tools', subtitle: 'Timing & pacing' },
}

interface VoiceoverSegment {
  id: string
  text: string
  startTime: number
  endTime: number
  voice: string
  effects: string[]
}

type LeftSidebarTab =
  | 'media'
  | 'templates'
  | 'elements'
  | 'audio'
  | 'text'
  | 'captions'
  | 'transcript'
  | 'effects'
  | 'transitions'
  | 'filters'
  | 'brand'
  | 'plugins'

const leftSidebarItems: { id: LeftSidebarTab; label: string; icon: LucideIcon }[] = [
  { id: 'media', label: 'Media', icon: Image },
  { id: 'templates', label: 'Templates', icon: Layers },
  { id: 'elements', label: 'Elements', icon: Shapes },
  { id: 'audio', label: 'Audio', icon: Music },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'captions', label: 'Captions', icon: Subtitles },
  { id: 'transcript', label: 'Transcript', icon: FileText },
  { id: 'effects', label: 'Effects', icon: Zap },
  { id: 'transitions', label: 'Transitions', icon: RotateCw },
  { id: 'filters', label: 'Filters', icon: Palette },
  { id: 'brand', label: 'Brand Kit', icon: BadgeCheck },
  { id: 'plugins', label: 'Plugins', icon: Plug },
]

const leftPanelTitles: Record<LeftSidebarTab, string> = {
  media: 'Media Library',
  templates: 'Templates',
  elements: 'Elements',
  audio: 'Audio',
  text: 'Text',
  captions: 'Generate Captions',
  transcript: 'Narrator Script',
  effects: 'Effects',
  transitions: 'Transitions',
  filters: 'Filters',
  brand: 'Brand Kit',
  plugins: 'Plugins',
}

export default function EditorPage() {
  const router = useRouter()
  const params = useParams()
  const searchParams = useSearchParams()
  const idFromParams = Array.isArray(params.projectId) ? params.projectId[0] : params.projectId;

  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(120) // 2 minutes example
  const [aiCommand, setAiCommand] = useState('')
  const [effects, setEffects] = useState<TimelineEffect[]>([])
  const [voiceoverSegments, setVoiceoverSegments] = useState<VoiceoverSegment[]>([])
  const [transcriptLocal, setTranscriptLocal] = useState<TranscriptSegment[] | null>(null)
  const [clipWindow, setClipWindow] = useState<{ startSec: number; endSec: number } | null>(null)
  const [selectedTool, setSelectedTool] = useState<string | null>(null)
  const [selectedSegment, setSelectedSegment] = useState<string | null>(null)
  const [projectId, setProjectId] = useState<string | null>(idFromParams || null);
  const [project, setProject] = useState<ProjectData | null>(null);
  const [isLoadingProject, setIsLoadingProject] = useState<boolean>(!!idFromParams)
  const [isSaving, setIsSaving] = useState(false)
  const [isTranscribing] = useState(false);
  const [isGenerating] = useState(false);
  const [clips, setClips] = useState<SuggestedClip[] | null>(null);
  const initialClipAppliedRef = useRef(false)
  const [showLeft, setShowLeft] = useState(true)
  const [showRight, setShowRight] = useState(true)
  const [rightPanelExpanded, setRightPanelExpanded] = useState(false)
  const [activeRightTab, setActiveRightTab] = useState<RightSidebarTab>('smartTools')
  const [chatCollapsed, setChatCollapsed] = useState(false)
  const [chatMode, setChatMode] = useState<'off'|'auto'|'percent'>('auto')
  const [chatPercent, setChatPercent] = useState(30)
  const refFileImage = useRef<HTMLInputElement | null>(null)
  const refFileAudio = useRef<HTMLInputElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const [attachments, setAttachments] = useState<Array<{ type: 'image' | 'audio' | 'file'; name: string; url: string }>>([])
  const [selectedLeftTab, setSelectedLeftTab] = useState<LeftSidebarTab>('transcript')
  const [previewSize, setPreviewSize] = useState<'sm'|'md'|'lg'>(() => {
    if (typeof window === 'undefined') return 'md'
    const v = window.localStorage.getItem('editor_preview_size')
    return (v === 'sm' || v === 'md' || v === 'lg') ? v : 'md'
  })
  const [isListening, setIsListening] = useState(false)
  const speechRef = useRef<any>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const LEFT_SIDEBAR_MIN_WIDTH = 320
  const LEFT_SIDEBAR_MAX_WIDTH = 560
  const RIGHT_ICON_RAIL_WIDTH = 64
  const RIGHT_SIDEBAR_MIN_WIDTH = 320
  const RIGHT_SIDEBAR_MAX_WIDTH = 640

  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

  const [leftSidebarWidth, setLeftSidebarWidth] = useState<number>(448)
  const [rightSidebarWidth, setRightSidebarWidth] = useState<number>(360)
  const VIDEO_MIN_WIDTH = 200
  const VIDEO_MAX_WIDTH = 520
  const [videoWidth, setVideoWidth] = useState<number>(previewSize === 'sm' ? 200 : previewSize === 'md' ? 260 : 340)
  const videoResizeActiveRef = useRef(false)
  const videoResizeEdgeRef = useRef<'left' | 'right' | 'top' | 'bottom'>('right')
  const videoResizeStartXRef = useRef(0)
  const videoResizeStartYRef = useRef(0)
  const videoResizeStartWidthRef = useRef(videoWidth)

  const leftResizeActiveRef = useRef(false)
  const rightResizeActiveRef = useRef(false)
  const leftResizeStartXRef = useRef(0)
  const rightResizeStartXRef = useRef(0)
  const leftResizeStartWidthRef = useRef(leftSidebarWidth)
  const rightResizeStartWidthRef = useRef(rightSidebarWidth)

  const handleLeftResizeStart = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!showLeft) return
    leftResizeActiveRef.current = true
    leftResizeStartXRef.current = event.clientX
    leftResizeStartWidthRef.current = leftSidebarWidth
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    event.preventDefault()
  }

  const handleRightResizeStart = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!showRight || !rightPanelExpanded) return
    rightResizeActiveRef.current = true
    rightResizeStartXRef.current = event.clientX
    rightResizeStartWidthRef.current = rightSidebarWidth
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    event.preventDefault()
  }

  const handleVideoResizeStart = (event: ReactMouseEvent<HTMLDivElement>, edge: 'left' | 'right' | 'top' | 'bottom' = 'right') => {
    videoResizeActiveRef.current = true
    videoResizeEdgeRef.current = edge
    videoResizeStartXRef.current = event.clientX
    videoResizeStartYRef.current = event.clientY
    videoResizeStartWidthRef.current = videoWidth
    document.body.style.cursor = 'ew-resize'
    document.body.style.userSelect = 'none'
    event.preventDefault()
  }

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      if (leftResizeActiveRef.current) {
        const delta = event.clientX - leftResizeStartXRef.current
        const nextWidth = clamp(leftResizeStartWidthRef.current + delta, LEFT_SIDEBAR_MIN_WIDTH, LEFT_SIDEBAR_MAX_WIDTH)
        setLeftSidebarWidth(nextWidth)
      }

      if (rightResizeActiveRef.current) {
        const delta = event.clientX - rightResizeStartXRef.current
        const nextWidth = clamp(rightResizeStartWidthRef.current + delta, RIGHT_SIDEBAR_MIN_WIDTH, RIGHT_SIDEBAR_MAX_WIDTH)
        setRightSidebarWidth(nextWidth)
      }

      if (videoResizeActiveRef.current) {
        const rawDeltaX = event.clientX - videoResizeStartXRef.current
        const rawDeltaY = event.clientY - videoResizeStartYRef.current
        let delta = 0
        switch (videoResizeEdgeRef.current) {
          case 'right':
            delta = rawDeltaX
            break
          case 'left':
            delta = -rawDeltaX
            break
          case 'bottom': {
            // Translate vertical drag to width using aspect ratio 9:16
            const dW = rawDeltaY * (9 / 16)
            delta = dW
            break
          }
          case 'top': {
            const dW = -rawDeltaY * (9 / 16)
            delta = dW
            break
          }
        }
        const next = clamp(videoResizeStartWidthRef.current + delta, VIDEO_MIN_WIDTH, VIDEO_MAX_WIDTH)
        setVideoWidth(next)
      }
    }

    const handleMouseUp = () => {
      if (leftResizeActiveRef.current || rightResizeActiveRef.current || videoResizeActiveRef.current) {
        leftResizeActiveRef.current = false
        rightResizeActiveRef.current = false
        videoResizeActiveRef.current = false
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
      }
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)

    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [LEFT_SIDEBAR_MIN_WIDTH, LEFT_SIDEBAR_MAX_WIDTH, RIGHT_SIDEBAR_MIN_WIDTH, RIGHT_SIDEBAR_MAX_WIDTH])

  const pipelineTriggeredRef = useRef({
    preprocess: false,
    transcribe: false,
    detect: false,
    extract: false,
    generate: false,
  })

  const pipelineRunnerInFlightRef = useRef(false)

  // Compute video URL for playback. If a clip window exists, use media fragments (#t=start,end)
  const activeVideoUrl = useMemo(() => {
    const base = typeof project?.videoUrl === 'string' ? project.videoUrl : ''
    if (!base) return ''
    const win = clipWindow
    if (win && typeof win.startSec === 'number' && typeof win.endSec === 'number' && win.endSec > win.startSec) {
      const start = Math.max(0, Math.floor(win.startSec))
      const end = Math.max(start + 1, Math.floor(win.endSec))
      return `${base}#t=${start},${end}`
    }
    return base
  }, [project, clipWindow])

  const onSeek = (t: number) => {
    try {
      if (videoRef.current) {
        videoRef.current.currentTime = Math.max(0, Math.min(t, videoRef.current.duration || t))
      }
      setCurrentTime(t)
    } catch {}
  }

  const tracks = useMemo(() => {
    const inferredDur = clips && clips.length > 0 ? Math.max(...clips.map(c => c.endSec)) : 0
    const dur = duration || inferredDur || 180
    if (clips && clips.length > 0) {
      return [
        {
          id: 'video-track',
          type: 'video' as const,
          items: clips.map((c, i) => ({ id: `clip-${i}`, start: c.startSec, end: c.endSec, label: `Clip ${i+1}` })),
        },
      ]
    }
    return [
      { id: 'video-track', type: 'video' as const, items: [{ id: 'whole', start: 0, end: dur, label: 'Video' }] },
    ]
  }, [clips, duration, project])

  // Listen for real-time updates to the project
  useEffect(() => {
    const id = idFromParams;
    if (!id) {
      setIsLoadingProject(false);
      return;
    }

    pipelineTriggeredRef.current = {
      preprocess: false,
      transcribe: false,
      detect: false,
      extract: false,
      generate: false,
    }

    const unsub = onSnapshot(doc(db, 'editorProjects', id), (snap) => {
      if (snap.exists()) {
        const data = { id: snap.id, ...snap.data() } as ProjectData;
        setProject(data);

        // Keep transcript around; we'll derive voiceover UI from it (and clip window if set)
        const transcript = Array.isArray(data.transcript) ? (data.transcript as TranscriptSegment[]) : null
        setTranscriptLocal(transcript)

        if (typeof data.duration === 'number') setDuration(data.duration);
        if (typeof data.currentTime === 'number') setCurrentTime(data.currentTime);
        if (Array.isArray(data.effects)) setEffects(data.effects as TimelineEffect[]);
        if (Array.isArray(data.clips)) setClips(data.clips as SuggestedClip[]);

        setProjectId(id);
      } else {
        console.error('Project not found in real-time listener');
        setProject(null);
      }
      setIsLoadingProject(false);
    }, (err) => {
      console.error('Failed to listen to project changes', err);
      setIsLoadingProject(false);
    });

    // Cleanup the listener when the component unmounts
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idFromParams]);

  useEffect(() => {
    if (!showRight) {
      setRightPanelExpanded(false)
    }
  }, [showRight])

  // Effect to advance the pipeline via backend runner (mode-aware)
  useEffect(() => {
    if (!project || !projectId) return
    if (project.status === 'clips_rendered' || project.status === 'clips_failed') return
    if (pipelineRunnerInFlightRef.current) return

    console.log(`[editor] pipeline runner triggered projectId=${projectId} status=${project.status} lastStep=${project.lastStep}`);

    const run = async () => {
      pipelineRunnerInFlightRef.current = true
      try {
        const hasStructured = Array.isArray(project.structuredClips) && (project.structuredClips as unknown[]).length > 0
        const hasRendered = Array.isArray(project.clips) && (project.clips as unknown[]).length > 0
        const generateRequested = project.generateRequested === true
        const preferredMode =
          project.preferredMode === 'fast' || project.preferredMode === 'heavy'
            ? project.preferredMode
            : 'fast'

        const mode = generateRequested ? 'heavy' : preferredMode
        console.log(`[editor] POST /api/run-pipeline projectId=${projectId}`);
        const res = await fetch('/api/run-pipeline', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId, mode }),
        })
        const text = await res.text();
        console.log(`[editor] /api/run-pipeline response status=${res.status} ok=${res.ok} text=${text.slice(0, 200)}`);
      } catch (error) {
        console.error('Failed to advance pipeline:', error)
      } finally {
        pipelineRunnerInFlightRef.current = false
      }
    }

    run()
  }, [project, projectId])

  // Deep link: if URL has ?clip=<index>, seek to that clip's start once clips are loaded
  useEffect(() => {
    if (initialClipAppliedRef.current) return
    const clipParam = searchParams?.get('clip')
    if (!clipParam) return
    const clipsArr = Array.isArray(clips) ? clips : null
    if (!clipsArr || clipsArr.length === 0) return

    if (clipParam === 'preview') {
      // For now, no special preview handling in editor timeline
      initialClipAppliedRef.current = true
      return
    }

    const idx = Number(clipParam)
    if (!Number.isFinite(idx) || idx < 0 || idx >= clipsArr.length) return
    const target = clipsArr[idx]
    if (!target || typeof (target as any).startSec !== 'number') return
    const s = (target as any).startSec as number
    const e = (target as any).endSec as number
    const clipDur = Math.max(0, e - s)
    setClipWindow({ startSec: s, endSec: e })
    setDuration(clipDur > 0 ? clipDur : duration)
    setCurrentTime(0)
    toast.success(`Loaded Clip ${idx + 1} in editor`)
    initialClipAppliedRef.current = true
    // Optionally: future enhancement to highlight/select the clip in UI
  }, [clips, searchParams])

  // Effect to redirect to clips page when generation is complete.
  // If user arrived with a deep link (?clip=...), stay on the editor for editing.
  useEffect(() => {
    const hasClipParam = Boolean(searchParams?.get('clip'))
    if (hasClipParam) return
    const clipsArray = project && Array.isArray(project.clips) ? (project.clips as unknown[]) : null
    if (project && project.status === 'clips_rendered' && clipsArray && clipsArray.length > 0) {
      window.location.href = `/clips/${projectId}`;
    }
  }, [project, projectId, searchParams]);

  // Derive voiceover segments from transcript, applying clip window if present and making times relative
  useEffect(() => {
    const t = transcriptLocal
    if (!t || t.length === 0) return
    const win = clipWindow
    let filtered = t
    if (win) {
      filtered = t.filter(seg => Math.min(seg.endSec, win.endSec) > Math.max(seg.startSec, win.startSec))
    }
    const baseStart = win ? win.startSec : 0
    const newSegments: VoiceoverSegment[] = filtered.map((seg, index) => ({
      id: seg.id || `${projectId}-${index}`,
      text: seg.text,
      startTime: Math.max(0, (seg.startSec - baseStart)),
      endTime: Math.max(0, (seg.endSec - baseStart)),
      voice: 'dramatic',
      effects: [],
    }))
    setVoiceoverSegments(newSegments)
  }, [transcriptLocal, clipWindow, projectId])

  // Init SpeechRecognition if available
  useEffect(() => {
    if (typeof window === 'undefined') return
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) return
    const rec: any = new SR()
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = (event: any) => {
      let interim = ''
      let final = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i]
        const transcript = res[0].transcript
        if (res.isFinal) final += transcript
        else interim += transcript
      }
      if (final) setAiCommand(prev => (prev + ' ' + final).trim())
      if (interim) setAiCommand(prev => (prev.split('\n')[0] + ' ' + interim).trim())
    }
    rec.onend = () => setIsListening(false)
    speechRef.current = rec
  }, [])

  const toggleListening = () => {
    const rec: any = speechRef.current
    if (!rec) {
      toast.message('Speech recognition not supported in this browser')
      return
    }
    if (isListening) {
      try { rec.stop() } catch {}
      setIsListening(false)
    } else {
      try { rec.start() } catch {}
      setIsListening(true)
    }
  }

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60)
    const seconds = Math.floor(time % 60)
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
  }

  const handlePlayPause = () => {
    setIsPlaying(!isPlaying)
  }

  const handleSaveDraft = async () => {
    setIsSaving(true)
    try {
      const basePayload = {
        duration,
        currentTime,
        effects,
        voiceoverSegments,
        updatedAt: serverTimestamp(),
      }

      if (projectId) {
        await setDoc(doc(db, 'editorProjects', projectId), basePayload, { merge: true })
      } else {
        const colRef = collection(db, 'editorProjects')
        const docRef = await addDoc(colRef, {
          ...basePayload,
          createdAt: serverTimestamp(),
        })
        const newId = docRef.id
        setProjectId(newId)

        // Navigate to the new dynamic URL
        router.replace(`/editor/${newId}`)
      }
    } catch (err) {
      console.error('Failed to save draft to Firestore', err)
      toast.error('Failed to save draft. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleAICommand = () => {
    if (!aiCommand.trim()) return

    // Parse AI command and add effect
    const timestamp = currentTime
    const newEffect: TimelineEffect = {
      id: Date.now().toString(),
      type: 'ai-command',
      timestamp,
      properties: { command: aiCommand, attachments }
    }
    
    setEffects(prev => [...prev, newEffect])
    setAiCommand('')
    // clear attachments after send
    setAttachments([])
  }

  const addEffect = (type: string) => {
    const newEffect: TimelineEffect = {
      id: Date.now().toString(),
      type,
      timestamp: currentTime,
      duration: type === 'transition' ? 1 : undefined,
      properties: {}
    }
    setEffects(prev => [...prev, newEffect])
  }

  const renderLeftPanelContent = () => {
    switch (selectedLeftTab) {
      case 'captions':
        return (
          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {[
              { title: 'Auto captions', desc: 'Automatically recognize speech in videos.' },
              { title: 'Manual captions', desc: 'Enter captions manually.' },
              { title: 'Upload caption file', desc: 'Supports .srt, .ass, .lrc' },
              { title: 'Auto lyrics', desc: 'Automatically recognize lyrics in songs.' },
            ].map(card => (
              <div key={card.title} className="rounded-2xl border border-white/[0.08] bg-white/[0.05] p-4 shadow-inner">
                <div className="mb-1 text-sm font-medium text-white">{card.title}</div>
                <div className="text-xs leading-relaxed text-white/70">{card.desc}</div>
              </div>
            ))}
          </div>
        )

      case 'transcript':
        return (
          <div className="flex h-full flex-col">
            <div className="mb-3">
              <label className="mb-1 block text-[11px] uppercase tracking-wide text-white/50">Voice Style</label>
              <select className="w-full rounded-lg border border-white/10 bg-[#0b0e15] px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary/40">
                {voiceStyles.map(style => (
                  <option key={style.id} value={style.id}>
                    {style.label} - {style.description}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
              {voiceoverSegments.map((segment) => (
                <div
                  key={segment.id}
                  className={`rounded-xl border p-3 transition-all ${selectedSegment === segment.id ? 'border-primary/70 bg-white/[0.08]' : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'}`}
                  onClick={() => setSelectedSegment(segment.id)}
                >
                  <div className="flex items-center justify-between text-[11px] text-white/70">
                    <span>{formatTime(segment.startTime)} - {formatTime(segment.endTime)}</span>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide">{segment.voice}</span>
                  </div>
                  <textarea
                    value={segment.text}
                    onChange={(e) => {
                      setVoiceoverSegments(prev => prev.map(s => s.id === segment.id ? { ...s, text: e.target.value } : s))
                    }}
                    className="mt-2 w-full resize-none rounded-lg border border-white/15 bg-[#0b0e15] px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary/40"
                    rows={3}
                  />
                  <div className="mt-3 flex gap-2 text-xs">
                    <button
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.08] px-3 py-1.5 text-white hover:bg-white/[0.12]"
                      onClick={(e) => {
                        e.stopPropagation()
                        setVoiceoverSegments(prev => prev.map(s => s.id === segment.id ? { ...s, effects: [...s.effects, 'laughter'] } : s))
                      }}
                    >
                      <Laugh className="h-3 w-3" /> Add Laugh
                    </button>
                    <button
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.08] px-3 py-1.5 text-white hover:bg-white/[0.12]"
                      onClick={(e) => {
                        e.stopPropagation()
                        toast.message('Pause effect coming soon')
                      }}
                    >
                      <Clock className="h-3 w-3" /> Pause
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-3">
              <button
                className="w-full rounded-xl border border-white/20 bg-white/[0.1] px-3 py-2 text-sm font-medium text-white hover:bg-white/[0.16]"
                onClick={() => {
                  const newSegment: VoiceoverSegment = {
                    id: Date.now().toString(),
                    text: 'New narrator text...',
                    startTime: currentTime,
                    endTime: currentTime + 5,
                    voice: 'dramatic',
                    effects: []
                  }
                  setVoiceoverSegments(prev => [...prev, newSegment])
                }}
              >
                <div className="flex items-center justify-center gap-2">
                  <Mic className="h-4 w-4" /> Add Narration
                </div>
              </button>
            </div>
          </div>
        )

      case 'effects':
      case 'elements':
      case 'media':
      case 'templates':
      case 'audio':
      case 'text':
      case 'transitions':
      case 'filters':
      case 'brand':
      case 'plugins':
        return (
          <div className="flex-1 overflow-y-auto pr-1">
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.04] p-6 text-center text-xs text-white/60">
              {leftPanelTitles[selectedLeftTab]} tools are coming soon.
            </div>
          </div>
        )

      default:
        return null
    }
  }

  const tools = [
    { id: 'transition', icon: RotateCw, label: 'Transition', color: 'text-blue-600' },
    { id: 'sound', icon: Volume, label: 'Sound FX', color: 'text-green-600' },
    { id: 'zoom', icon: ZoomIn, label: 'Zoom', color: 'text-purple-600' },
    { id: 'circle', icon: CircleDot, label: 'Circle', color: 'text-red-600' },
    { id: 'text', icon: Type, label: 'Text', color: 'text-yellow-600' },
    { id: 'cut', icon: Scissors, label: 'Cut', color: 'text-gray-600' },
    { id: 'animation', icon: Move, label: 'Animation', color: 'text-pink-600' },
    { id: 'filter', icon: Palette, label: 'Filter', color: 'text-indigo-600' },
    { id: 'blur', icon: Eye, label: 'Blur', color: 'text-cyan-600' },
    { id: 'music', icon: Music, label: 'Music', color: 'text-orange-600' },
  ]

  const renderRightPanelBody = (tab: RightSidebarTab) => {
    if (tab === 'smartTools') {
      return (
        <>
          {clips && clips.length > 0 && (
            <section className="rounded-2xl border border-white/12 bg-white/[0.04] p-5 shadow-inner">
              <header className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>AI Suggested Clips</span>
              </header>
              <div className="max-h-64 space-y-4 overflow-y-auto pr-1">
                {clips.map((clip, index) => (
                  <article
                    key={clip.id ?? `${clip.startSec}-${clip.endSec}-${index}`}
                    className="rounded-xl border border-white/10 bg-white/[0.08] p-4 transition hover:border-primary/50 hover:bg-white/[0.12]"
                  >
                    <div className="flex items-baseline justify-between text-[11px] text-white/70">
                      <span className="font-semibold">Clip Score</span>
                      <span className="text-sm font-bold text-primary">{clip.score}%</span>
                    </div>
                    <div className="mt-1 text-[11px] text-white/50">
                      {formatTime(clip.startSec)} - {formatTime(clip.endSec)}
                    </div>
                    <p className="mt-2 text-sm leading-snug text-white/80">{clip.reason}</p>
                    <Button
                      size="sm"
                      className="mt-3 w-full text-xs"
                      onClick={() => {
                        /* Logic to focus/load this clip into editor */
                      }}
                    >
                      Apply Clip
                    </Button>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-2xl border border-white/12 bg-white/[0.03] p-5">
            <header className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
              <Edit3 className="h-4 w-4 text-primary" />
              <span>Editing Tools</span>
            </header>
            <div className="grid grid-cols-2 gap-3">
              {tools.map((tool) => {
                const Icon = tool.icon
                const active = selectedTool === tool.id
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      setSelectedTool(tool.id)
                      addEffect(tool.id)
                    }}
                    className={cn(
                      "flex h-16 flex-col items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-xs text-white/70 transition hover:bg-white/[0.1]",
                      active && "border-primary bg-primary/20 text-white shadow-lg shadow-primary/20"
                    )}
                  >
                    <Icon className={cn("h-5 w-5", tool.color)} />
                    <span className="mt-1">{tool.label}</span>
                  </button>
                )
              })}
            </div>

            <div className="mt-6 space-y-2">
              <h4 className="text-sm font-medium text-white">Applied Effects</h4>
              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {effects.map((effect) => (
                  <div
                    key={effect.id}
                    className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2 text-sm text-white/80"
                  >
                    <div>
                      <div className="font-medium capitalize">{effect.type}</div>
                      <div className="text-xs text-white/50">
                        {formatTime(effect.timestamp)}
                        {typeof effect.properties.command === 'string' && effect.properties.command.length > 0 && (
                          <div className="mt-1 text-xs italic text-white/60">&quot;{effect.properties.command}&quot;</div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="text-xs text-white/50 transition hover:text-white"
                      onClick={() => setEffects(prev => prev.filter(e => e.id !== effect.id))}
                    >
                      Remove
                    </button>
                  </div>
                ))}

                {effects.length === 0 && (
                  <div className="rounded-lg border border-dashed border-white/15 py-6 text-center text-xs text-white/45">
                    No effects added yet
                  </div>
                )}
              </div>
            </div>

            <Button className="mt-6 w-full" size="lg">
              Next: Review & Export
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </section>
        </>
      )
    }

    const meta = rightPanelMeta[tab]
    return (
      <section className="rounded-2xl border border-white/12 bg-white/[0.03] p-6 text-white/80">
        <h3 className="text-lg font-semibold text-white">{meta.title}</h3>
        <p className="mt-2 text-sm text-white/60">{meta.subtitle} controls are coming soon.</p>
        <p className="mt-4 text-xs text-white/50">Stay tuned while we finish polishing this panel.</p>
      </section>
    )
  }

  const voiceStyles = [
    { id: 'calm', label: 'Calm', description: 'Smooth and relaxed' },
    { id: 'meme', label: 'Meme', description: 'Internet culture style' },
    { id: 'professional', label: 'Professional', description: 'Clear and authoritative' }
  ]

  if (isLoadingProject || isTranscribing || isGenerating || (project && (project.status === 'transcribing' || project.status === 'generating_clips'))) {
    let statusMessage = 'Loading your project...';
    if (isTranscribing || (project && project.status === 'transcribing')) {
      statusMessage = 'Transcribing video, this may take a moment...';
    } else if (isGenerating || (project && project.status === 'generating_clips')) {
      statusMessage = 'Analyzing transcript and generating clips...';
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 flex-col space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-gray-600 text-sm">
          {statusMessage}
        </p>
      </div>
    )
  }

  return (
    <div className="min-h-screen overflow-hidden bg-[#f5f7fb]">
      <div className="flex min-h-screen max-h-screen overflow-hidden">
        {showLeft ? (
          <aside
            className="flex flex-col overflow-hidden border-r border-[#101a32] bg-[#040b16] text-white"
            style={{ width: leftSidebarWidth, minWidth: LEFT_SIDEBAR_MIN_WIDTH, maxWidth: LEFT_SIDEBAR_MAX_WIDTH }}
          >
            <div className="flex flex-1 min-h-0 overflow-hidden">
              {/* Icon rail */}
              <div className="flex w-16 flex-col items-center gap-1 border-r border-[#0f1c33] bg-[#050d1f] py-3">
                {leftSidebarItems.map(({ id, icon: Icon, label }) => {
                  const active = selectedLeftTab === id
                  return (
                    <button
                      key={id}
                      onClick={() => setSelectedLeftTab(id)}
                      className={`flex h-11 w-11 items-center justify-center rounded-lg transition ${
                        active
                          ? 'bg-[#2d6bff] text-white shadow-lg shadow-[#2d6bff]/40'
                          : 'text-white/60 hover:bg-white/5 hover:text-white'
                      }`}
                      title={label}
                    >
                      <Icon className="h-5 w-5" />
                    </button>
                  )
                })}
              </div>

              {/* Content panel */}
              <div className="flex-1 min-h-0 overflow-hidden border-l border-[#132345] bg-[#0a162c] p-6 text-white">
                <div className="flex h-full min-h-0 flex-col gap-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold tracking-wide text-white">{leftPanelTitles[selectedLeftTab]}</h3>
                      <p className="text-[11px] text-white/50">Explore available options for this tool.</p>
                    </div>
                    <button
                      className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] text-white/70 transition hover:border-white/20 hover:bg-white/10"
                      onClick={() => toast.message('Collections coming soon')}
                    >
                      Browse
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto pr-2">
                    {renderLeftPanelContent()}
                  </div>
                </div>
              </div>
            </div>
          </aside>
        ) : null}
        {showLeft ? (
          <div
            className="flex-shrink-0 w-1 cursor-col-resize bg-transparent hover:bg-[#1a2d52]/60"
            onMouseDown={handleLeftResizeStart}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize left sidebar"
          />
        ) : null}
        <div className="flex-1 flex max-h-screen flex-col overflow-hidden">
          {/* Header */}
          <header className="flex-shrink-0 border-b border-[#d8e3ff] bg-white/95 backdrop-blur">
            <div className="px-6 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-2">
                    <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
                      <Sparkles className="w-5 h-5 text-white" />
                    </div>
                    <span className="text-xl font-bold">ClipNarrate Editor</span>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <Button variant="outline" onClick={() => setShowLeft(v => !v)}>
                    {showLeft ? 'Hide Left' : 'Show Left'}
                  </Button>
                  <Button variant="outline" onClick={() => setShowRight(v => !v)}>
                    {showRight ? 'Hide Right' : 'Show Right'}
                  </Button>
                  {/* Preview size selector */}
                  <select
                    className="h-9 px-2 border rounded-md bg-background text-sm"
                    value={previewSize}
                    onChange={(e) => {
                      const v = e.target.value as 'sm'|'md'|'lg'
                      setPreviewSize(v)
                      if (typeof window !== 'undefined') window.localStorage.setItem('editor_preview_size', v)
                    }}
                    title="Preview size"
                  >
                    <option value="sm">Small</option>
                    <option value="md">Medium</option>
                    <option value="lg">Large</option>
                  </select>
                  <Button variant="outline" onClick={handleSaveDraft} disabled={isSaving}>
                    <Save className="w-4 h-4 mr-2" />
                    {isSaving ? 'Saving…' : 'Save Draft'}
                  </Button>
                  <Button
                    onClick={async () => {
                      if (!projectId) return
                      try {
                        await setDoc(doc(db, 'editorProjects', projectId), { generateRequested: true, updatedAt: serverTimestamp() }, { merge: true })
                        await fetch('/api/run-pipeline', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ projectId, mode: 'heavy' }),
                        })
                      } catch (e) {
                        console.error('Failed to start generation', e)
                      }
                    }}
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Export
                  </Button>
                </div>
              </div>
            </div>
          </header>

          <div className="flex-1 overflow-hidden px-6 py-6">
            <div className="mx-auto flex h-full w-full max-w-5xl flex-col items-center justify-start gap-2 pt-2">
              {/* Center Panel - Video Player */}
              <Card className="bg-transparent shadow-none border-0">
                <CardContent className="p-0 bg-transparent">
                  <div className="relative flex items-start justify-center">
                    <div className="w-full" style={{ maxWidth: videoWidth }}>
                      <div className="relative aspect-[9/16] w-full overflow-hidden bg-transparent rounded-xl shadow-sm group">
                        {activeVideoUrl ? (
                          <video
                            ref={videoRef}
                            className="w-full h-full object-contain"
                            controls
                            preload="metadata"
                            src={activeVideoUrl}
                            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                            onLoadedMetadata={(e) => {
                              const d = e.currentTarget.duration
                              if (!Number.isNaN(d) && Number.isFinite(d)) setDuration(d)
                            }}
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-foreground/60">
                            <div className="text-center">
                              <Play className="mx-auto mb-4 h-16 w-16 opacity-50" />
                              <p>Video Preview</p>
                              <p className="text-sm opacity-75">Your video will appear here</p>
                            </div>
                          </div>
                        )}
                        {/* Edge handles */}
                        <div
                          className="absolute left-0 top-1/2 -translate-y-1/2 h-10 w-1 cursor-ew-resize bg-white/20 opacity-0 transition-opacity group-hover:opacity-100"
                          onMouseDown={(e) => handleVideoResizeStart(e, 'left')}
                          role="separator"
                          aria-orientation="vertical"
                          aria-label="Resize from left"
                        />
                        <div
                          className="absolute right-0 top-1/2 -translate-y-1/2 h-10 w-1 cursor-ew-resize bg-white/20 opacity-0 transition-opacity group-hover:opacity-100"
                          onMouseDown={(e) => handleVideoResizeStart(e, 'right')}
                          role="separator"
                          aria-orientation="vertical"
                          aria-label="Resize from right"
                        />
                        {/* Corner handles (width-only to keep 9:16) */}
                        <div
                          className="absolute -bottom-2 -left-2 h-3 w-3 cursor-nwse-resize rounded-full border border-white/40 bg-white/70 opacity-0 shadow-sm transition-opacity group-hover:opacity-100"
                          onMouseDown={(e) => handleVideoResizeStart(e, 'left')}
                          aria-label="Resize from bottom-left"
                        />
                        <div
                          className="absolute -bottom-2 -right-2 h-3 w-3 cursor-nesw-resize rounded-full border border-white/40 bg-white/70 opacity-0 shadow-sm transition-opacity group-hover:opacity-100"
                          onMouseDown={(e) => handleVideoResizeStart(e, 'right')}
                          aria-label="Resize from bottom-right"
                        />
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Timeline */}
              <div className="mt-3 w-full">
                <Timeline
                  duration={(duration && duration > 0)
                    ? duration
                    : (clips && clips.length > 0 ? Math.max(...clips.map(c => c.endSec)) : 180)}
                  currentTime={currentTime}
                  onSeek={onSeek}
                  tracks={tracks}
                />
              </div>
            </div>
          </div>
        </div>
        {showRight ? (
          <aside className="flex min-h-full border-l border-[#101a32] bg-[#040b16] text-white">
            {rightPanelExpanded ? (
              <div
                className="flex flex-col border-r border-[#0f1f36] bg-[#0a162c]"
                style={{ width: rightSidebarWidth, minWidth: RIGHT_SIDEBAR_MIN_WIDTH, maxWidth: RIGHT_SIDEBAR_MAX_WIDTH }}
              >
                <div className="flex items-center justify-between border-b border-[#122749] px-6 py-5">
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.32em] text-white/45">{rightPanelMeta[activeRightTab].subtitle}</div>
                    <h3 className="mt-1 text-lg font-semibold text-white">{rightPanelMeta[activeRightTab].title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRightPanelExpanded(false)}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-white/70 transition hover:border-white/30 hover:text-white"
                    aria-label="Collapse panel"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
                  {renderRightPanelBody(activeRightTab)}
                </div>
              </div>
            ) : null}

            <div
              className="flex-shrink-0 w-1 cursor-col-resize bg-transparent hover:bg-[#1a2d52]/60"
              onMouseDown={handleRightResizeStart}
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize right sidebar"
            />

            <div className="flex w-16 flex-col items-center gap-3 border-l border-[#0f1f36] bg-[#050d1f] py-4">
              <button
                type="button"
                onClick={() => setRightPanelExpanded((prev) => !prev)}
                className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#13294d] bg-[#0b1a33] text-xs text-white/70 transition hover:border-[#1d3b70] hover:bg-[#102441] hover:text-white"
                title={rightPanelExpanded ? 'Collapse panel' : 'Expand panel'}
                aria-label={rightPanelExpanded ? 'Collapse panel' : 'Expand panel'}
              >
                {rightPanelExpanded ? <ArrowRight className="h-5 w-5" /> : <ArrowLeft className="h-5 w-5" />}
              </button>
              {rightSidebarTabs.map((tab) => {
                const Icon = tab.icon
                const isActive = activeRightTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveRightTab(tab.id)
                      setRightPanelExpanded(true)
                    }}
                    className={cn(
                      "flex h-16 w-12 flex-col items-center justify-center rounded-xl border border-transparent text-[11px] font-medium text-white/60 transition-all",
                      isActive
                        ? "border-[#2d6bff]/80 bg-[#0f2040] text-[#7bb3ff] shadow-[0_0_0_1px_rgba(45,107,255,0.45)]"
                        : "hover:border-white/15 hover:bg-white/5 hover:text-white"
                    )}
                    title={tab.label}
                    aria-pressed={isActive}
                  >
                    <Icon className={cn("h-5 w-5", isActive ? "text-[#7bb3ff]" : "text-white/70")} />
                    <span className="mt-1 text-center leading-tight">{tab.label}</span>
                  </button>
                )
              })}
            </div>
          </aside>
        ) : null}
      </div>

      {/* Bottom-fixed Chat Composer */}
      {!chatCollapsed ? (
        <div className="fixed bottom-4 left-0 right-0 z-40 flex justify-center px-4">
          <div className="relative w-full max-w-4xl rounded-2xl border border-gray-200 bg-white/95 px-5 pt-3 pb-3 shadow-lg backdrop-blur">
            {/* Small hide button at top-right inside pill */}
            <button
              onClick={() => setChatCollapsed(true)}
              className="absolute -top-3 right-3 h-6 w-6 rounded-full border border-gray-200 bg-white text-gray-600 shadow hover:bg-gray-50"
              aria-label="Hide composer"
              title="Hide"
            >
              <ArrowDown className="h-3 w-3" />
            </button>

            {/* Attachments preview */}
            {attachments.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {attachments.map((att, idx) => (
                  <div key={`${att.name}-${idx}`} className="flex items-center gap-2 rounded-md border border-gray-200 bg-gray-50 p-2 text-xs">
                    {att.type === 'image' ? (
                      <img src={att.url} alt={att.name} className="h-10 w-10 rounded object-cover" />
                    ) : att.type === 'audio' ? (
                      <audio src={att.url} controls className="h-8" />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded bg-white text-gray-500">File</div>
                    )}
                    <span className="max-w-[200px] truncate" title={att.name}>{att.name}</span>
                    <button
                      className="ml-1 text-gray-500 hover:text-gray-700"
                      onClick={() => setAttachments(prev => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove attachment"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Top: Input (autosize up to 5 lines) */}
            <div className="flex items-start gap-2">
              <textarea
                ref={textareaRef}
                placeholder="Describe an edit…"
                value={aiCommand}
                onChange={(e) => setAiCommand(e.target.value)}
                onInput={(e) => {
                  const el = e.currentTarget
                  const maxPx = 5 * 24 // ~5 lines
                  el.style.height = 'auto'
                  const h = Math.min(el.scrollHeight, maxPx)
                  el.style.height = `${h}px`
                  el.style.overflowY = el.scrollHeight > maxPx ? 'auto' : 'hidden'
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleAICommand()
                  }
                }}
                rows={1}
                className="flex-1 max-h-32 resize-none bg-transparent px-1 text-sm outline-none"
              />
            </div>

            {/* Bottom: Options */}
            <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
              <div className="flex items-center gap-3">
                <button className={`${chatMode==='off' ? 'text-foreground font-medium' : ''}`} onClick={() => setChatMode('off')}>Off</button>
                <button className={`${chatMode==='auto' ? 'text-foreground font-medium' : ''}`} onClick={() => setChatMode('auto')}>Auto</button>
                <button className={`${chatMode==='percent' ? 'text-foreground font-medium' : ''}`} onClick={() => setChatMode('percent')}>{chatPercent}%</button>
                <span className="mx-1">|</span>
                <button onClick={() => refFileImage.current?.click()} className="inline-flex items-center gap-1 hover:text-foreground">
                  <Upload className="h-3 w-3" /> Reference
                </button>
                <button onClick={() => refFileAudio.current?.click()} className="inline-flex items-center gap-1 hover:text-foreground">
                  <Music className="h-3 w-3" /> Audio
                </button>
                <button onClick={() => toast.message('Enhance prompt coming soon')} className="inline-flex items-center gap-1 hover:text-foreground">
                  <Sparkles className="h-3 w-3" /> Enhance
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={toggleListening}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-full border ${isListening ? 'border-primary bg-primary text-white' : 'border-gray-300 hover:bg-gray-50'}`}
                  aria-label="Voice input"
                  title={isListening ? 'Stop listening' : 'Start voice input'}
                >
                  <Mic className="h-4 w-4" />
                </button>
                <button
                  onClick={handleAICommand}
                  disabled={!aiCommand.trim()}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-full ${aiCommand.trim() ? 'bg-primary text-white hover:opacity-90' : 'cursor-not-allowed bg-gray-200 text-gray-400'}`}
                  aria-label="Send"
                  title={aiCommand.trim() ? 'Send' : 'Type something to enable'}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Hidden file inputs */}
            <input
              ref={refFileImage}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files && e.target.files[0]
                if (f) {
                  const url = URL.createObjectURL(f)
                  const type: 'image' | 'file' = f.type.startsWith('image/') ? 'image' : 'file'
                  setAttachments(prev => [...prev, { type, name: f.name, url }])
                  toast.success('Reference uploaded')
                }
              }}
            />
            <input
              ref={refFileAudio}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files && e.target.files[0]
                if (f) {
                  const url = URL.createObjectURL(f)
                  setAttachments(prev => [...prev, { type: 'audio', name: f.name, url }])
                  toast.success('Audio uploaded')
                }
              }}
            />
          </div>
        </div>
      ) : (
        <button
          onClick={() => setChatCollapsed(false)}
          className="fixed bottom-4 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white shadow-lg"
          aria-label="Show composer"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      )}
    </div>
  )
}
