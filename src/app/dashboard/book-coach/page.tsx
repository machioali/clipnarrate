'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp,
  BookOpen,
  ChevronDown,
  Download,
  FileText,
  GraduationCap,
  History,
  Home,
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

type StudyMode = 'roadmap' | 'quiz' | 'ask' | 'final_test'

type ComposerRatioOption = {
  id: string
  label: string
}

const COMPOSER_RATIOS: ComposerRatioOption[] = [
  { id: '16:9', label: 'Landscape' },
  { id: '1:1', label: 'Square' },
]

type StudyModelOption = {
  id: string
  label: string
}

const STUDY_MODELS: StudyModelOption[] = [
  { id: 'book-coach-v1', label: 'BookCoach v1' },
  { id: 'book-coach-v2', label: 'BookCoach v2' },
]

type RoadmapStep = {
  id: string
  title: string
  description: string
  targetMinutes: number
}

type QuizOption = {
  id: string
  label: string
}

type QuizQuestion = {
  id: string
  prompt: string
  options: QuizOption[]
  correctOptionId: string
}

type QuizAttempt = {
  id: string
  createdAt: number
  mode: StudyMode
  questions: QuizQuestion[]
  answers: Record<string, string>
  submittedAt: number | null
  score: number | null
  status: 'draft' | 'submitted' | 'passed' | 'failed'
}

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  createdAt: number
  content: string
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value))
}

function buildSeededImage(seed: string) {
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/960/540`
}

function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function buildRoadmap(title: string, difficulty: number, sessionsPerWeek: number): RoadmapStep[] {
  const base = Math.max(6, Math.round(10 + difficulty * 10))
  const sessions = Math.max(2, Math.min(7, sessionsPerWeek))
  const chapterCount = Math.max(5, Math.round(base / 2))
  const minutes = Math.round(20 + difficulty * 35)

  return Array.from({ length: chapterCount }).map((_, idx) => {
    const n = idx + 1
    const targets = minutes + Math.round((idx % sessions) * 5)
    return {
      id: `step-${n}`,
      title: `Session ${n}: ${title} — Chapter focus ${n}`,
      description:
        n === 1
          ? 'Skim the table of contents, define your goal, and capture key terms.'
          : n === chapterCount
            ? 'Review notes, summarize the big ideas, and prepare for the final assessment.'
            : 'Read the assigned section, extract key concepts, and answer quick recall questions.',
      targetMinutes: targets,
    }
  })
}

function buildQuestions(title: string, count: number): QuizQuestion[] {
  const safeTitle = title.trim() || 'this book'
  return Array.from({ length: count }).map((_, idx) => {
    const qn = idx + 1
    const correct = `opt-${qn}-b`
    return {
      id: `q-${Date.now()}-${qn}-${Math.random().toString(16).slice(2)}`,
      prompt: `Question ${qn}: Based on “${safeTitle}”, which statement best summarizes the key idea in section ${qn}?`,
      options: [
        { id: `opt-${qn}-a`, label: 'It focuses on memorizing trivia without context.' },
        { id: correct, label: 'It connects concepts, examples, and practice into understanding.' },
        { id: `opt-${qn}-c`, label: 'It avoids applying ideas to real situations.' },
        { id: `opt-${qn}-d`, label: 'It is only about speed, not retention.' },
      ],
      correctOptionId: correct,
    }
  })
}

function scoreAttempt(questions: QuizQuestion[], answers: Record<string, string>) {
  const total = questions.length
  if (!total) return 0
  const correct = questions.reduce((acc, q) => (answers[q.id] === q.correctOptionId ? acc + 1 : acc), 0)
  return Math.round((correct / total) * 100)
}

function createCertificateHtml(params: {
  learnerName: string
  bookTitle: string
  score: number
  completedAt: number
}) {
  const { learnerName, bookTitle, score, completedAt } = params
  const date = new Date(completedAt).toLocaleDateString([], { year: 'numeric', month: 'short', day: '2-digit' })
  const safeName = (learnerName || 'Learner').replace(/[<>]/g, '')
  const safeTitle = (bookTitle || 'Untitled Book').replace(/[<>]/g, '')

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Certificate — ${safeTitle}</title>
  <style>
    :root { --blue:#2d6bff; --navy:#131c45; }
    body{ margin:0; font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial; background:#f5f7ff; color:var(--navy); }
    .wrap{ max-width:900px; margin:48px auto; padding:24px; }
    .card{ background:white; border:1px solid #dfe4ff; border-radius:28px; padding:44px; box-shadow:0 24px 48px rgba(88,112,255,0.12); }
    .badge{ display:inline-flex; align-items:center; gap:10px; border-radius:999px; padding:10px 14px; background:rgba(45,107,255,0.10); color:var(--blue); font-weight:700; font-size:12px; letter-spacing:0.18em; text-transform:uppercase; }
    h1{ margin:22px 0 12px; font-size:34px; letter-spacing:-0.02em; }
    .sub{ color:#4f5c90; font-size:14px; line-height:1.7; }
    .name{ margin:30px 0 6px; font-size:28px; font-weight:800; }
    .meta{ margin-top:22px; display:flex; flex-wrap:wrap; gap:12px; color:#4f5c90; font-size:12px; }
    .pill{ border-radius:999px; border:1px solid #dfe4ff; padding:8px 12px; background:#fff; }
    .sig{ margin-top:34px; display:flex; justify-content:space-between; gap:18px; }
    .line{ flex:1; border-top:1px solid #dfe4ff; margin-top:22px; }
    .sigLabel{ font-size:12px; color:#4f5c90; margin-top:10px; }
    .brand{ margin-top:28px; display:flex; justify-content:space-between; align-items:center; }
    .logo{ width:44px; height:44px; border-radius:16px; background:linear-gradient(135deg,var(--blue),#5c8dff); color:white; display:flex; align-items:center; justify-content:center; font-weight:800; }
    @media print { body{ background:white; } .wrap{ margin:0; } .card{ box-shadow:none; border:none; border-radius:0; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="badge">ClipNarrate Learning</div>
      <h1>Certificate of Completion</h1>
      <div class="sub">This certifies that the learner has successfully completed the guided study plan and assessment for:</div>
      <div class="name">${safeName}</div>
      <div class="sub"><strong>${safeTitle}</strong></div>
      <div class="meta">
        <div class="pill">Score: <strong>${score}%</strong></div>
        <div class="pill">Completed: <strong>${date}</strong></div>
        <div class="pill">Credential ID: <strong>${completedAt}</strong></div>
      </div>
      <div class="sig">
        <div style="flex:1">
          <div class="line"></div>
          <div class="sigLabel">Instructor</div>
        </div>
        <div style="flex:1">
          <div class="line"></div>
          <div class="sigLabel">Learner</div>
        </div>
      </div>
      <div class="brand">
        <div class="logo">CN</div>
        <div class="sub">Generated by ClipNarrate • Learn smarter, retain longer</div>
      </div>
    </div>
  </div>
</body>
</html>`
}

export default function BookCoachPage() {
  const [assistInput, setAssistInput] = useState('')
  const [activeNavTab, setActiveNavTab] = useState<NavTabKey>('home')

  const [chipReference, setChipReference] = useState<boolean>(false)
  const [chipEnhance, setChipEnhance] = useState<boolean>(false)
  const [composerRatioId, setComposerRatioId] = useState<string>(COMPOSER_RATIOS[0]?.id ?? '16:9')
  const [studyModelId, setStudyModelId] = useState<string>(STUDY_MODELS[0]?.id ?? 'book-coach-v1')

  const [studyMode, setStudyMode] = useState<StudyMode>('roadmap')
  const [learnerName, setLearnerName] = useState<string>('')

  const [difficulty, setDifficulty] = useState<number>(0.55)
  const [sessionsPerWeek, setSessionsPerWeek] = useState<number>(4)
  const [quizCount, setQuizCount] = useState<number>(6)
  const [finalCount, setFinalCount] = useState<number>(10)

  const [bookFile, setBookFile] = useState<File | null>(null)
  const [bookUrl, setBookUrl] = useState<string | null>(null)
  const [bookTitle, setBookTitle] = useState<string>('')

  const [roadmap, setRoadmap] = useState<RoadmapStep[]>([])
  const [generatedImages, setGeneratedImages] = useState<string[]>([])

  const [chat, setChat] = useState<ChatMessage[]>([])

  const [attempts, setAttempts] = useState<QuizAttempt[]>([])
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null)

  const [certificateUrl, setCertificateUrl] = useState<string | null>(null)

  const [isGenerating, setIsGenerating] = useState(false)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const bookInputRef = useRef<HTMLInputElement | null>(null)

  const revokeBook = useCallback((url: string | null) => {
    if (url) URL.revokeObjectURL(url)
  }, [])

  const revokeCertificate = useCallback((url: string | null) => {
    if (url) URL.revokeObjectURL(url)
  }, [])

  useEffect(() => {
    return () => {
      revokeBook(bookUrl)
      revokeCertificate(certificateUrl)
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [bookUrl, certificateUrl, revokeBook, revokeCertificate])

  const activeRatio = useMemo(() => {
    return COMPOSER_RATIOS.find((entry) => entry.id === composerRatioId) ?? COMPOSER_RATIOS[0]
  }, [composerRatioId])

  const aspectMeta = useMemo(() => {
    const id = composerRatioId
    const orientation = id === '1:1' ? 'square' : 'landscape'
    return { id, label: activeRatio?.label ?? id, orientation }
  }, [activeRatio?.label, composerRatioId])

  const selectedModel = useMemo(() => {
    return STUDY_MODELS.find((entry) => entry.id === studyModelId) ?? STUDY_MODELS[0]
  }, [studyModelId])

  const bookDisplayTitle = useMemo(() => {
    const fromName = bookFile?.name?.replace(/\.[^.]+$/, '') ?? ''
    return (bookTitle || fromName || 'Untitled Book').trim()
  }, [bookFile?.name, bookTitle])

  const canGenerate = useMemo(() => {
    return Boolean(bookUrl) && !isGenerating
  }, [bookUrl, isGenerating])

  const activeAttempt = useMemo(() => {
    return attempts.find((item) => item.id === activeAttemptId) ?? null
  }, [activeAttemptId, attempts])

  const processBook = useCallback(
    (file: File | null) => {
      if (!file) return false
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
      if (!isPdf) return false
      if (file.size > 80 * 1024 * 1024) return false

      setBookFile(file)
      setChipReference(true)
      revokeBook(bookUrl)
      setBookUrl(URL.createObjectURL(file))
      setBookTitle((prev) => prev || file.name.replace(/\.[^.]+$/, ''))
      setChat([])
      setAttempts([])
      setActiveAttemptId(null)
      setRoadmap([])
      setGeneratedImages([])
      revokeCertificate(certificateUrl)
      setCertificateUrl(null)
      return true
    },
    [bookUrl, certificateUrl, revokeBook, revokeCertificate]
  )

  const handleUpload: React.ChangeEventHandler<HTMLInputElement> = useCallback(
    (event) => {
      const file = event.target.files?.[0] ?? null
      const accepted = processBook(file)
      if (accepted) event.target.value = ''
    },
    [processBook]
  )

  const handleDrop: React.DragEventHandler<HTMLDivElement> = useCallback(
    (event) => {
      event.preventDefault()
      const file = event.dataTransfer.files?.[0] ?? null
      processBook(file)
    },
    [processBook]
  )

  const clearBook = useCallback(() => {
    setBookFile(null)
    setChipReference(false)
    revokeBook(bookUrl)
    setBookUrl(null)
    setRoadmap([])
    setGeneratedImages([])
    setAttempts([])
    setActiveAttemptId(null)
    setChat([])
    revokeCertificate(certificateUrl)
    setCertificateUrl(null)
    if (bookInputRef.current) bookInputRef.current.value = ''
  }, [bookUrl, certificateUrl, revokeBook, revokeCertificate])

  const appendChat = useCallback((message: ChatMessage) => {
    setChat((prev) => [message, ...prev])
  }, [])

  const createAttempt = useCallback(
    (mode: StudyMode, count: number) => {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`
      const questions = buildQuestions(bookDisplayTitle, count)
      const next: QuizAttempt = {
        id,
        createdAt: Date.now(),
        mode,
        questions,
        answers: {},
        submittedAt: null,
        score: null,
        status: 'draft',
      }
      setAttempts((prev) => [next, ...prev])
      setActiveAttemptId(id)
      return id
    },
    [bookDisplayTitle]
  )

  const updateAttemptAnswer = useCallback((attemptId: string, questionId: string, optionId: string) => {
    setAttempts((prev) =>
      prev.map((item) =>
        item.id === attemptId
          ? {
              ...item,
              answers: {
                ...item.answers,
                [questionId]: optionId,
              },
            }
          : item
      )
    )
  }, [])

  const submitAttempt = useCallback(
    (attemptId: string) => {
      setAttempts((prev) =>
        prev.map((item) => {
          if (item.id !== attemptId) return item
          const score = scoreAttempt(item.questions, item.answers)
          const passed = score >= 70
          return {
            ...item,
            score,
            submittedAt: Date.now(),
            status: passed ? 'passed' : 'failed',
          }
        })
      )
    },
    []
  )

  const ensureCertificate = useCallback(
    (score: number) => {
      const html = createCertificateHtml({
        learnerName: learnerName.trim() || 'Learner',
        bookTitle: bookDisplayTitle,
        score,
        completedAt: Date.now(),
      })
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      revokeCertificate(certificateUrl)
      setCertificateUrl(url)
    },
    [bookDisplayTitle, certificateUrl, learnerName, revokeCertificate]
  )

  const handleDownloadCertificate = useCallback(() => {
    if (!certificateUrl) return
    const link = document.createElement('a')
    link.href = certificateUrl
    link.download = `${bookDisplayTitle.replace(/\s+/g, '-').toLowerCase()}-certificate.html`
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }, [bookDisplayTitle, certificateUrl])

  const handleGenerate = useCallback(() => {
    if (!bookUrl || isGenerating) return

    const seedPrefix = `${bookDisplayTitle}-${selectedModel?.id ?? 'model'}-${Math.round(difficulty * 100)}`

    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    setIsGenerating(true)

    if (studyMode === 'ask') {
      const userText = assistInput.trim()
      if (!userText) {
        setIsGenerating(false)
        return
      }

      const userMsg: ChatMessage = {
        id: `${Date.now()}-u`,
        role: 'user',
        createdAt: Date.now(),
        content: userText,
      }
      appendChat(userMsg)
      setAssistInput('')

      timeoutRef.current = setTimeout(() => {
        const assistant: ChatMessage = {
          id: `${Date.now()}-a`,
          role: 'assistant',
          createdAt: Date.now(),
          content: `Here’s a study-friendly answer based on “${bookDisplayTitle}”: break the topic into 3 parts, define key terms, then apply them with a mini exercise. Try summarizing the last section in 2-3 sentences and quiz yourself on the definitions.`,
        }
        appendChat(assistant)
        setIsGenerating(false)
      }, 900)
      return
    }

    if (studyMode === 'roadmap') {
      timeoutRef.current = setTimeout(() => {
        const nextRoadmap = buildRoadmap(bookDisplayTitle, clamp01(difficulty), sessionsPerWeek)
        setRoadmap(nextRoadmap)
        setGeneratedImages([
          buildSeededImage(`${seedPrefix}-cover`),
          buildSeededImage(`${seedPrefix}-scene-1`),
          buildSeededImage(`${seedPrefix}-scene-2`),
        ])
        setIsGenerating(false)
      }, 1100)
      return
    }

    if (studyMode === 'quiz') {
      timeoutRef.current = setTimeout(() => {
        createAttempt('quiz', Math.max(3, Math.min(12, quizCount)))
        setGeneratedImages((prev) => (prev.length ? prev : [buildSeededImage(`${seedPrefix}-quiz`)]))
        setIsGenerating(false)
      }, 950)
      return
    }

    timeoutRef.current = setTimeout(() => {
      const id = createAttempt('final_test', Math.max(6, Math.min(20, finalCount)))
      setIsGenerating(false)
      setTimeout(() => {
        setActiveAttemptId(id)
      }, 0)
    }, 1000)
  }, [
    appendChat,
    assistInput,
    bookDisplayTitle,
    bookUrl,
    createAttempt,
    difficulty,
    finalCount,
    isGenerating,
    quizCount,
    selectedModel?.id,
    sessionsPerWeek,
    studyMode,
  ])

  useEffect(() => {
    if (!activeAttempt || activeAttempt.mode !== 'final_test') return
    if (activeAttempt.status !== 'passed') return
    if (typeof activeAttempt.score !== 'number') return
    ensureCertificate(activeAttempt.score)
  }, [activeAttempt, ensureCertificate])

  const attemptLabel = useMemo(() => {
    if (!activeAttempt) return null
    return activeAttempt.mode === 'final_test' ? 'Final Test' : 'Quiz'
  }, [activeAttempt])

  return (
    <div className="relative flex h-screen min-h-screen overflow-hidden bg-[#f5f7ff]">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 pb-28 pt-6 md:px-8">
          <header className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-7 shadow-[0_24px_48px_rgba(88,112,255,0.12)]">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#e8efff] px-3 py-1 text-xs font-semibold text-[#2d6bff]">
                  <BookOpen className="h-4 w-4" />
                  Book Coach
                </div>
                <h1 className="text-2xl font-semibold tracking-tight text-[#131c45] sm:text-3xl">
                  Learn faster with visuals, quizzes, and a roadmap
                </h1>
                <p className="text-sm leading-relaxed text-[#4f5c90]">
                  Upload a PDF, generate a study plan, ask questions, and prove mastery with a final test.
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

          <div className="min-w-0 flex-1 space-y-6">
            {activeNavTab !== 'home' ? (
              <div className="rounded-3xl border border-[#dfe4ff] bg-white px-6 py-10 shadow-sm">
                <h2 className="text-lg font-semibold text-[#131c45]">
                  {activeNavTab === 'history' ? 'History' : 'Public'}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#4f5c90]">
                  {activeNavTab === 'history'
                    ? 'Your completed roadmaps, quizzes, and certificates will appear here.'
                    : 'Public learning collections will appear here soon.'}
                </p>
              </div>
            ) : (
              <>
                <div
                  onDrop={handleDrop}
                  onDragOver={(event) => event.preventDefault()}
                  className={cn(
                    'rounded-3xl border border-dashed border-[#c9d2ff] bg-white/70 p-6 shadow-sm transition',
                    bookUrl ? 'border-solid bg-white' : 'hover:border-[#2d6bff]'
                  )}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#edf1ff] text-[#2d6bff]">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-[#131c45]">Upload a PDF book</div>
                        <div className="text-xs text-[#4f5c90]">Drop a PDF here or choose a file to begin.</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="rounded-full border-[#dfe4ff]"
                        onClick={() => bookInputRef.current?.click()}
                      >
                        <Upload className="mr-2 h-4 w-4" />
                        Choose PDF
                      </Button>
                      <input ref={bookInputRef} type="file" accept="application/pdf" className="hidden" onChange={handleUpload} />
                      {bookUrl ? (
                        <Button type="button" variant="ghost" className="rounded-full" onClick={clearBook}>
                          <X className="mr-2 h-4 w-4" />
                          Clear
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {bookUrl ? (
                    <div className="mt-5 grid gap-4 lg:grid-cols-12">
                      <div className="lg:col-span-7">
                        <div className="rounded-2xl border border-[#dfe4ff] bg-[#f7f9ff] p-4">
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#1c2451]">Title</div>
                              <div className="truncate text-sm font-semibold text-[#131c45]">{bookDisplayTitle}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#2d6bff] shadow-sm">
                                PDF Ready
                              </div>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                            <label className="text-xs font-medium text-[#4f5c90]">Custom title</label>
                            <input
                              value={bookTitle}
                              onChange={(e) => setBookTitle(e.target.value)}
                              className="h-9 w-full rounded-xl border border-[#dfe4ff] bg-white px-3 text-sm text-[#131c45] outline-none transition focus:border-[#2d6bff]/60"
                              placeholder="Optional"
                            />
                          </div>
                          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                            <label className="text-xs font-medium text-[#4f5c90]">Learner name</label>
                            <input
                              value={learnerName}
                              onChange={(e) => setLearnerName(e.target.value)}
                              className="h-9 w-full rounded-xl border border-[#dfe4ff] bg-white px-3 text-sm text-[#131c45] outline-none transition focus:border-[#2d6bff]/60"
                              placeholder="For certificate"
                            />
                          </div>
                        </div>

                        <div className="mt-4 overflow-hidden rounded-2xl border border-[#dfe4ff] bg-white">
                          <div className="flex items-center justify-between border-b border-[#e6ebff] px-4 py-3">
                            <div className="text-sm font-semibold text-[#131c45]">PDF Preview</div>
                            <div className="text-xs text-[#4f5c90]">Scroll inside preview</div>
                          </div>
                          <iframe title="PDF preview" src={bookUrl} className="h-[420px] w-full bg-white" />
                        </div>
                      </div>

                      <div className="lg:col-span-5 space-y-4">
                        <div className="rounded-2xl border border-[#dfe4ff] bg-white p-5 shadow-sm">
                          <div className="flex items-center justify-between">
                            <div className="text-sm font-semibold text-[#131c45]">Learning workspace</div>
                            <div className="rounded-full bg-[#edf1ff] px-3 py-1 text-[11px] font-semibold text-[#2d6bff]">
                              {studyMode === 'roadmap'
                                ? 'Roadmap'
                                : studyMode === 'quiz'
                                  ? 'Quiz'
                                  : studyMode === 'ask'
                                    ? 'Q&A'
                                    : 'Final Test'}
                            </div>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-[#4f5c90]">
                            Use the right sidebar to change mode. Press Generate to create the roadmap, quizzes, or final test.
                          </p>
                        </div>

                        {generatedImages.length ? (
                          <div className="rounded-2xl border border-[#dfe4ff] bg-white p-4 shadow-sm">
                            <div className="text-sm font-semibold text-[#131c45]">Visual summaries</div>
                            <div className="mt-3 grid grid-cols-2 gap-2">
                              {generatedImages.slice(0, 4).map((url) => (
                                <div key={url} className="overflow-hidden rounded-xl border border-[#e6ebff] bg-[#f7f9ff]">
                                  <img src={url} alt="Generated" className="h-28 w-full object-cover" />
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {roadmap.length ? (
                          <div className="rounded-2xl border border-[#dfe4ff] bg-white p-5 shadow-sm">
                            <div className="flex items-center justify-between">
                              <div className="text-sm font-semibold text-[#131c45]">Roadmap</div>
                              <div className="text-xs font-semibold text-[#4f5c90]">{roadmap.length} sessions</div>
                            </div>
                            <div className="mt-3 space-y-3">
                              {roadmap.slice(0, 6).map((step) => (
                                <div key={step.id} className="rounded-xl border border-[#e6ebff] bg-[#f7f9ff] p-3">
                                  <div className="text-xs font-semibold text-[#1c2451]">{step.title}</div>
                                  <div className="mt-1 text-[11px] leading-relaxed text-[#4f5c90]">{step.description}</div>
                                  <div className="mt-2 text-[11px] font-semibold text-[#2d6bff]">{step.targetMinutes} min</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="grid gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-7 space-y-6">
                    <div className="rounded-3xl border border-[#dfe4ff] bg-white p-6 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-lg font-semibold text-[#131c45]">Q&A</div>
                          <div className="mt-1 text-sm text-[#4f5c90]">Switch mode to Q&A and ask questions in the composer.</div>
                        </div>
                        <div className="rounded-full bg-[#edf1ff] px-3 py-1 text-[11px] font-semibold text-[#2d6bff]">
                          {chat.length} messages
                        </div>
                      </div>

                      <div className="mt-4 space-y-3">
                        {chat.length ? (
                          chat.slice(0, 8).map((msg) => (
                            <div
                              key={msg.id}
                              className={cn(
                                'rounded-2xl border px-4 py-3',
                                msg.role === 'assistant'
                                  ? 'border-[#dfe4ff] bg-[#f7f9ff]'
                                  : 'border-[#e6ebff] bg-white'
                              )}
                            >
                              <div className="flex items-center justify-between text-[11px] text-[#4f5c90]">
                                <div className="font-semibold text-[#1c2451]">{msg.role === 'assistant' ? 'Coach' : 'You'}</div>
                                <div>{formatTime(msg.createdAt)}</div>
                              </div>
                              <div className="mt-2 text-sm leading-relaxed text-[#131c45]">{msg.content}</div>
                            </div>
                          ))
                        ) : (
                          <div className="rounded-2xl border border-dashed border-[#dfe4ff] bg-[#fbfcff] p-6 text-sm text-[#4f5c90]">
                            Upload a PDF, switch mode to Q&A, and ask your first question.
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="rounded-3xl border border-[#dfe4ff] bg-white p-6 shadow-sm">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="text-lg font-semibold text-[#131c45]">{attemptLabel ?? 'Quizzes & Final Test'}</div>
                          <div className="mt-1 text-sm text-[#4f5c90]">
                            Generate a quiz or final test, answer questions, then submit for a score.
                          </div>
                        </div>
                        {activeAttempt ? (
                          <div className="rounded-full bg-[#edf1ff] px-3 py-1 text-[11px] font-semibold text-[#2d6bff]">
                            {activeAttempt.status === 'draft'
                              ? 'In progress'
                              : activeAttempt.status === 'passed'
                                ? `Passed (${activeAttempt.score ?? 0}%)`
                                : `Scored ${activeAttempt.score ?? 0}%`}
                          </div>
                        ) : null}
                      </div>

                      {activeAttempt ? (
                        <div className="mt-5 space-y-4">
                          {activeAttempt.questions.map((q) => (
                            <div key={q.id} className="rounded-2xl border border-[#e6ebff] bg-[#f7f9ff] p-4">
                              <div className="text-sm font-semibold text-[#131c45]">{q.prompt}</div>
                              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                {q.options.map((opt) => {
                                  const chosen = activeAttempt.answers[q.id] === opt.id
                                  const locked = activeAttempt.status !== 'draft'
                                  const correct = activeAttempt.status !== 'draft' && opt.id === q.correctOptionId
                                  const wrong = activeAttempt.status !== 'draft' && chosen && opt.id !== q.correctOptionId
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => {
                                        if (!locked) updateAttemptAnswer(activeAttempt.id, q.id, opt.id)
                                      }}
                                      className={cn(
                                        'rounded-xl border px-3 py-2 text-left text-[12px] transition',
                                        chosen ? 'border-[#2d6bff] bg-white' : 'border-[#dfe4ff] bg-white/70 hover:bg-white',
                                        correct && 'border-[#2d6bff] bg-[#edf1ff]',
                                        wrong && 'border-[#ff4d4d] bg-[#fff1f1]'
                                      )}
                                    >
                                      <div className="font-medium text-[#1c2451]">{opt.label}</div>
                                    </button>
                                  )
                                })}
                              </div>
                            </div>
                          ))}

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="text-xs text-[#4f5c90]">
                              {activeAttempt.status === 'draft'
                                ? 'Submit when you are ready.'
                                : activeAttempt.submittedAt
                                  ? `Submitted ${formatTime(activeAttempt.submittedAt)}`
                                  : null}
                            </div>
                            <div className="flex items-center gap-2">
                              {activeAttempt.status === 'draft' ? (
                                <Button type="button" onClick={() => submitAttempt(activeAttempt.id)} className="rounded-full bg-[#2d6bff]">
                                  Submit
                                </Button>
                              ) : null}
                              {certificateUrl ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  className="rounded-full border-[#dfe4ff]"
                                  onClick={handleDownloadCertificate}
                                >
                                  <Download className="mr-2 h-4 w-4" />
                                  Download Certificate
                                </Button>
                              ) : null}
                            </div>
                          </div>

                          {activeAttempt.status === 'failed' ? (
                            <div className="rounded-2xl border border-[#ffd7d7] bg-[#fff5f5] p-4 text-sm text-[#7a1b1b]">
                              You didn’t pass yet. Try generating a quiz, review the roadmap, then retake the final test.
                            </div>
                          ) : null}

                          {activeAttempt.status === 'passed' ? (
                            <div className="rounded-2xl border border-[#dfe4ff] bg-[#edf1ff] p-4 text-sm text-[#1c2451]">
                              Certificate unlocked. Download it now, or keep practicing with quizzes.
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <div className="mt-5 rounded-2xl border border-dashed border-[#dfe4ff] bg-[#fbfcff] p-6 text-sm text-[#4f5c90]">
                          No quiz yet. Upload a PDF, then click Generate in Quiz or Final Test mode.
                        </div>
                      )}

                      {attempts.length ? (
                        <div className="mt-6 border-t border-[#eef2ff] pt-5">
                          <div className="text-sm font-semibold text-[#131c45]">Recent attempts</div>
                          <div className="mt-3 grid gap-2">
                            {attempts.slice(0, 5).map((attempt) => (
                              <button
                                key={attempt.id}
                                type="button"
                                onClick={() => setActiveAttemptId(attempt.id)}
                                className={cn(
                                  'flex items-center justify-between rounded-2xl border px-4 py-3 text-left text-[12px] transition',
                                  attempt.id === activeAttemptId
                                    ? 'border-[#2d6bff] bg-[#edf1ff]'
                                    : 'border-[#e6ebff] bg-white hover:bg-[#f7f9ff]'
                                )}
                              >
                                <div className="min-w-0">
                                  <div className="truncate font-semibold text-[#1c2451]">
                                    {attempt.mode === 'final_test' ? 'Final Test' : 'Quiz'} • {formatTime(attempt.createdAt)}
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-[#4f5c90]">
                                    {attempt.status === 'draft'
                                      ? `${attempt.questions.length} questions • in progress`
                                      : `${attempt.questions.length} questions • score ${attempt.score ?? 0}%`}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  {attempt.status === 'passed' ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[10px] font-semibold text-[#2d6bff]">
                                      <GraduationCap className="h-3.5 w-3.5" /> Passed
                                    </span>
                                  ) : attempt.status === 'failed' ? (
                                    <span className="rounded-full bg-white px-3 py-1 text-[10px] font-semibold text-[#ff4d4d]">
                                      Failed
                                    </span>
                                  ) : (
                                    <span className="rounded-full bg-white px-3 py-1 text-[10px] font-semibold text-[#4f5c90]">
                                      Draft
                                    </span>
                                  )}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="lg:col-span-5" />
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <aside className="relative w-[420px] shrink-0 border-l border-[#e2e7ff] bg-white text-[#1c2451]">
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-[#eef1ff] px-8 py-6">
            <h2 className="text-sm font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Settings</h2>
            <button
              type="button"
              onClick={() => {
                setStudyMode('roadmap')
                setDifficulty(0.55)
                setSessionsPerWeek(4)
                setQuizCount(6)
                setFinalCount(10)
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
                  <p className="text-[0.55rem] font-semibold uppercase tracking-[0.3em] text-[#9aa4d0]">Current mode</p>
                  <h3 className="mt-1 truncate text-base font-semibold text-[#1c2451]">
                    {studyMode === 'roadmap'
                      ? 'Roadmap'
                      : studyMode === 'quiz'
                        ? 'Quiz'
                        : studyMode === 'ask'
                          ? 'Q&A'
                          : 'Final Test'}
                  </h3>
                  <p className="mt-1 text-[0.7rem] text-[#66739e]">Use the bottom composer to generate in the selected mode.</p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#edf1ff] text-[#2d6bff]">
                  {studyMode === 'ask' ? <Mic className="h-5 w-5" /> : <Wand2 className="h-5 w-5" />}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {([
                  { id: 'roadmap', label: 'Roadmap' },
                  { id: 'quiz', label: 'Quiz' },
                  { id: 'ask', label: 'Q&A' },
                  { id: 'final_test', label: 'Final Test' },
                ] as { id: StudyMode; label: string }[]).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setStudyMode(m.id)}
                    className={cn(
                      'rounded-xl border border-[#dde3ff] bg-white px-3 py-2 text-left text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-[#5c69a7] transition hover:border-[#c3cffc] hover:text-[#3040a2]',
                      studyMode === m.id ? 'border-[#4a6cff] bg-[#ecf1ff] text-[#243292] shadow-[0_6px_14px_rgba(74,108,255,0.2)]' : ''
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </section>

            <section className="mt-6 space-y-6">
              <div className="rounded-2xl border border-[#e2e9ff] bg-white p-5 shadow-[0_18px_42px_rgba(41,65,101,0.08)]">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.24em] text-[#7e8bb0]">
                  <span>Difficulty</span>
                  <span className="rounded-full bg-[#eff3ff] px-3 py-1 text-xs font-semibold text-[#4157d0]">{Math.round(difficulty * 100)}%</span>
                </div>
                <p className="mt-2 text-xs text-[#66739e]">Higher difficulty generates deeper questions and longer sessions.</p>
                <Slider value={[difficulty]} onValueChange={(v) => setDifficulty(v[0] ?? 0)} max={1} step={0.01} className="mt-4" />
              </div>

              <div className="rounded-2xl border border-[#e2e9ff] bg-white p-5 shadow-[0_18px_42px_rgba(41,65,101,0.08)]">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.24em] text-[#7e8bb0]">
                  <span>Sessions / week</span>
                  <span className="rounded-full bg-[#eff3ff] px-3 py-1 text-xs font-semibold text-[#4157d0]">{sessionsPerWeek}</span>
                </div>
                <p className="mt-2 text-xs text-[#66739e]">Controls how many sessions are generated in your roadmap.</p>
                <Slider
                  value={[sessionsPerWeek]}
                  onValueChange={(v) => setSessionsPerWeek(Math.round(v[0] ?? 4))}
                  min={2}
                  max={7}
                  step={1}
                  className="mt-4"
                />
              </div>

              <div className="rounded-2xl border border-[#e2e9ff] bg-white p-5 shadow-[0_18px_42px_rgba(41,65,101,0.08)]">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.24em] text-[#7e8bb0]">
                  <span>Quiz size</span>
                  <span className="rounded-full bg-[#eff3ff] px-3 py-1 text-xs font-semibold text-[#4157d0]">{quizCount}</span>
                </div>
                <p className="mt-2 text-xs text-[#66739e]">Questions generated per quiz.</p>
                <Slider value={[quizCount]} onValueChange={(v) => setQuizCount(Math.round(v[0] ?? 6))} min={3} max={12} step={1} className="mt-4" />
              </div>

              <div className="rounded-2xl border border-[#e2e9ff] bg-white p-5 shadow-[0_18px_42px_rgba(41,65,101,0.08)]">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.24em] text-[#7e8bb0]">
                  <span>Final test size</span>
                  <span className="rounded-full bg-[#eff3ff] px-3 py-1 text-xs font-semibold text-[#4157d0]">{finalCount}</span>
                </div>
                <p className="mt-2 text-xs text-[#66739e]">Questions generated for the final assessment.</p>
                <Slider value={[finalCount]} onValueChange={(v) => setFinalCount(Math.round(v[0] ?? 10))} min={6} max={20} step={1} className="mt-4" />
              </div>

              <div className="rounded-2xl border border-[#e2e9ff] bg-white px-5 py-5 shadow-[0_18px_42px_rgba(41,65,101,0.08)]">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-[#1c2451]">Certificate</h3>
                    <p className="text-xs text-[#66739e]">Unlocked by passing the final test.</p>
                  </div>
                  <span className="rounded-full bg-[#f0f3ff] px-3 py-1 text-xs font-semibold text-[#4a6cff]">70%+</span>
                </div>
                {certificateUrl ? (
                  <Button
                    type="button"
                    onClick={handleDownloadCertificate}
                    className="mt-4 w-full rounded-full bg-gradient-to-r from-[#4a6cff] via-[#6287ff] to-[#7aa0ff] text-white shadow-[0_18px_36px_rgba(74,108,255,0.32)] transition hover:brightness-110"
                  >
                    <Download className="mr-2 h-4 w-4" /> Download certificate
                  </Button>
                ) : (
                  <div className="mt-4 rounded-2xl border border-[#e4e8ff] bg-[#f8f9ff] px-4 py-3 text-sm text-[#56649c]">
                    Pass the final test to unlock a certificate download.
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </aside>

      <div className="fixed bottom-0 left-0 right-0 z-30 flex justify-center px-4 pb-5 pointer-events-none">
        <div className="pointer-events-auto ml-10 w-full max-w-4xl space-y-3">
          {chipReference && bookUrl ? (
            <div className="inline-flex max-w-xs items-center gap-2 rounded-full border border-[#dfe5ff] bg-white/95 px-2.5 py-1.5 text-[10px] text-[#1c2451] shadow-sm">
              <div className="relative h-7 w-7 overflow-hidden rounded-lg border border-[#dfe5ff] bg-[#f5f7ff]">
                <div className="flex h-full w-full items-center justify-center text-[#4a6cff]">
                  <FileText className="h-4 w-4" />
                </div>
              </div>
              <span className="min-w-0 truncate text-[10px] font-medium">{bookFile?.name ?? ''}</span>
              <button
                type="button"
                onClick={clearBook}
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
                placeholder={studyMode === 'ask' ? 'Ask a question about the book...' : 'Optional note...'}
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
                  onClick={() => bookInputRef.current?.click()}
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

                <input ref={bookInputRef} type="file" accept="application/pdf" onChange={handleUpload} className="hidden" />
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
                        <BookOpen className="h-4 w-4 text-[#4a6cff]" />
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
                    {STUDY_MODELS.map((model) => (
                      <DropdownMenuItem
                        key={model.id}
                        onSelect={() => setStudyModelId(model.id)}
                        className={cn(
                          'flex items-start gap-3 rounded-xl px-2.5 py-2 text-left text-[11px] outline-none transition',
                          model.id === studyModelId ? 'bg-[#edf1ff] text-[#1c2451]' : 'hover:bg-[#f4f6ff] hover:text-[#1c2451]'
                        )}
                      >
                        <span className="mt-0.5 flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border border-[#dfe5ff] bg-white">
                          <Wand2 className="h-4 w-4 text-[#4a6cff]" />
                        </span>
                        <div className="flex flex-1 flex-col leading-tight">
                          <span className="text-[12px] font-semibold text-[#1c2451]">{model.label}</span>
                          <span className="text-[10px] text-[#8b96c1]">Learning generation model</span>
                        </div>
                        {model.id === studyModelId ? (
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

          <div className="flex items-center justify-between px-2 text-[11px] text-[#8b96c1]">
            <div>
              Mode: <span className="font-semibold text-[#4f5c90]">{studyMode}</span>
            </div>
            <div>
              {bookUrl ? 'Ctrl/Cmd + Enter to generate' : 'Upload a PDF to enable generation'}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
