'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, Plus, FolderOpen, Clock, Users, Sparkles, BarChart3, Filter, Calendar, MoreHorizontal, Star, Play, Edit, Trash2, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

type ProjectStatus = 'draft' | 'in-progress' | 'review' | 'completed' | 'archived'

type Project = {
  id: string
  title: string
  description?: string
  thumbnail?: string
  status: ProjectStatus
  createdAt: number
  lastModified: number
  duration?: number
  sceneCount?: number
  collaboration?: boolean
  tags?: string[]
  progress?: number
  owner?: string
}

const MOCK_PROJECTS: Project[] = [
  {
    id: 'proj-1',
    title: 'Cyberpunk Chase',
    description: 'Neon-drenched pursuit through rain-slicked streets.',
    thumbnail: 'https://picsum.photos/seed/proj1/400/225',
    status: 'in-progress',
    createdAt: Date.now() - 86400000 * 3,
    lastModified: Date.now() - 3600000,
    duration: 180,
    sceneCount: 12,
    collaboration: true,
    tags: ['cyberpunk', 'chase', 'night'],
    progress: 65,
    owner: 'You',
  },
  {
    id: 'proj-2',
    title: 'Ghibli Sunrise',
    description: 'Gentle dawn over whimsical countryside.',
    thumbnail: 'https://picsum.photos/seed/proj2/400/225',
    status: 'review',
    createdAt: Date.now() - 86400000 * 7,
    lastModified: Date.now() - 86400000,
    duration: 95,
    sceneCount: 8,
    collaboration: false,
    tags: ['ghibli', 'sunrise', 'pastoral'],
    progress: 90,
    owner: 'You',
  },
  {
    id: 'proj-3',
    title: 'Product Spotlight',
    description: 'Minimalist product hero on marble.',
    thumbnail: 'https://picsum.photos/seed/proj3/400/225',
    status: 'completed',
    createdAt: Date.now() - 86400000 * 14,
    lastModified: Date.now() - 86400000 * 2,
    duration: 30,
    sceneCount: 3,
    collaboration: false,
    tags: ['product', 'minimal', 'studio'],
    progress: 100,
    owner: 'You',
  },
]

const STATUS_COLORS: Record<ProjectStatus, string> = {
  draft: 'bg-gray-100 text-gray-700',
  'in-progress': 'bg-blue-100 text-blue-700',
  review: 'bg-amber-100 text-amber-700',
  completed: 'bg-green-100 text-green-700',
  archived: 'bg-slate-100 text-slate-700',
}

function statusLabel(status: ProjectStatus) {
  switch (status) {
    case 'draft': return 'Draft'
    case 'in-progress': return 'In Progress'
    case 'review': return 'Review'
    case 'completed': return 'Completed'
    case 'archived': return 'Archived'
    default: return status
  }
}

function formatTimestamp(ts: number) {
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function ProjectsPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'all'>('all')
  const [sortBy, setSortBy] = useState<'lastModified' | 'createdAt' | 'title'>('lastModified')

  const filteredAndSorted = useMemo(() => {
    let filtered = MOCK_PROJECTS

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      filtered = filtered.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.description?.toLowerCase().includes(q) ||
          p.tags?.some((t) => t.toLowerCase().includes(q))
      )
    }

    if (statusFilter !== 'all') {
      filtered = filtered.filter((p) => p.status === statusFilter)
    }

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'lastModified':
          return b.lastModified - a.lastModified
        case 'createdAt':
          return b.createdAt - a.createdAt
        case 'title':
          return a.title.localeCompare(b.title)
        default:
          return 0
      }
    })
  }, [searchQuery, statusFilter, sortBy])

  const stats = useMemo(() => {
    const total = MOCK_PROJECTS.length
    const inProgress = MOCK_PROJECTS.filter((p) => p.status === 'in-progress').length
    const completed = MOCK_PROJECTS.filter((p) => p.status === 'completed').length
    const collab = MOCK_PROJECTS.filter((p) => p.collaboration).length
    return { total, inProgress, completed, collab }
  }, [])

  return (
    <div className="min-h-screen bg-[#f4f6ff] px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-8">
        {/* Header */}
        <header className="rounded-3xl border border-[#dfe6ff] bg-white/90 px-6 py-8 shadow-[0_24px_48px_rgba(45,107,255,0.1)] backdrop-blur">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#e8f0ff] px-3 py-1 text-xs font-semibold text-[#2d6bff]">
                <FolderOpen className="h-4 w-4" />
                Project Hub
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-[#14204b] sm:text-4xl">
                All your cinematic projects in one place
              </h1>
              <p className="text-sm leading-relaxed text-[#516097]">
                Browse, search, and manage your projects. Start new ones with AI assistance or templates.
              </p>
              <div className="flex flex-wrap gap-3 text-sm text-[#516097]">
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Sparkles className="h-4 w-4 text-[#2d6bff]" /> AI-powered creation
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Users className="h-4 w-4 text-[#2d6bff]" /> Real-time collaboration
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <BarChart3 className="h-4 w-4 text-[#2d6bff]" /> Progress insights
                </span>
              </div>
            </div>

            {/* Stats */}
            <div className="grid w-full max-w-sm gap-4 rounded-2xl border border-[#2d6bff]/15 bg-gradient-to-br from-white to-[#f4f7ff] p-5 text-sm text-[#1c2451]">
              <div className="flex items-center justify-between">
                <span>Total projects</span>
                <span className="text-lg font-semibold text-[#2d6bff]">{stats.total}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>In progress</span>
                <span className="text-lg font-semibold">{stats.inProgress}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Completed</span>
                <span className="text-lg font-semibold">{stats.completed}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Collaborative</span>
                <span className="text-lg font-semibold">{stats.collab}</span>
              </div>
              <Button asChild className="mt-4 w-full rounded-full bg-[#2d6bff] text-white shadow-[0_16px_32px_rgba(45,107,255,0.28)] hover:brightness-105">
                <Link href="/editor/new">
                  <Plus className="mr-2 h-4 w-4" /> New Project
                </Link>
              </Button>
            </div>
          </div>
        </header>

        {/* Toolbar */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5d6796]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects by name, description, or tags..."
                className="w-full rounded-xl border border-[#cdd6ff] bg-[#f8faff] pl-10 pr-4 text-sm text-[#1d264f] placeholder:text-[#6b76a9] outline-none focus:ring-2 focus:ring-[#2d6bff]/40"
              />
            </div>

            {/* Status filter */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="rounded-full border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]">
                  <Filter className="mr-2 h-4 w-4" />
                  {statusFilter === 'all' ? 'All Status' : statusLabel(statusFilter)}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="rounded-xl border-[#cdd6ff] bg-white">
                {(['all', 'draft', 'in-progress', 'review', 'completed', 'archived'] as const).map((s) => (
                  <DropdownMenuItem
                    key={s}
                    onClick={() => setStatusFilter(s as ProjectStatus | 'all')}
                    className={cn(
                      'rounded-lg',
                      statusFilter === s && 'bg-[#eef2ff] text-[#1d2d68]'
                    )}
                  >
                    {s === 'all' ? 'All Status' : statusLabel(s as ProjectStatus)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Sort */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="rounded-full border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]">
                  <Calendar className="mr-2 h-4 w-4" />
                  {sortBy === 'lastModified' ? 'Last Modified' : sortBy === 'createdAt' ? 'Created' : 'Title'}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="rounded-xl border-[#cdd6ff] bg-white">
                {(['lastModified', 'createdAt', 'title'] as const).map((s) => (
                  <DropdownMenuItem
                    key={s}
                    onClick={() => setSortBy(s)}
                    className={cn(
                      'rounded-lg',
                      sortBy === s && 'bg-[#eef2ff] text-[#1d2d68]'
                    )}
                  >
                    {s === 'lastModified' ? 'Last Modified' : s === 'createdAt' ? 'Created' : 'Title'}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </section>

        {/* Project grid */}
        <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredAndSorted.map((project) => (
            <Card key={project.id} className="group rounded-3xl border border-[#dde4ff] bg-white shadow-[0_18px_32px_rgba(15,23,42,0.08)] transition-all hover:shadow-[0_24px_48px_rgba(45,107,255,0.12)]">
              <CardContent className="p-0">
                <div className="relative">
                  {/* Thumbnail */}
                  <div className="relative aspect-video overflow-hidden rounded-t-3xl">
                    <img
                      src={project.thumbnail}
                      alt={project.title}
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-3 flex items-center gap-2 text-xs font-semibold text-white">
                      <Play className="h-4 w-4" />
                      {project.duration ? `${Math.floor(project.duration / 60)}:${(project.duration % 60).toString().padStart(2, '0')}` : '—:—'}
                    </div>
                    {project.collaboration && (
                      <div className="absolute top-3 right-3 rounded-full bg-white/80 px-2 py-1 text-[11px] font-semibold text-[#1d2d68]">
                        <Users className="mr-1 inline h-3 w-3" /> Collab
                      </div>
                    )}
                  </div>

                  {/* Body */}
                  <div className="p-5">
                    <div className="mb-3 flex items-start justify-between gap-2">
                      <h3 className="flex-1 truncate text-base font-semibold text-[#14204b]">{project.title}</h3>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-[#5d6796] hover:bg-[#eef2ff]">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="rounded-xl border-[#cdd6ff] bg-white">
                          <DropdownMenuItem className="rounded-lg">
                            <Edit className="mr-2 h-4 w-4" /> Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem className="rounded-lg">
                            <Download className="mr-2 h-4 w-4" /> Export
                          </DropdownMenuItem>
                          <DropdownMenuItem className="rounded-lg text-red-600">
                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {project.description && (
                      <p className="mb-4 line-clamp-2 text-sm text-[#5a6696]">{project.description}</p>
                    )}

                    {/* Metadata */}
                    <div className="mb-4 space-y-2 text-xs text-[#5d6796]">
                      <div className="flex items-center justify-between">
                        <span>Status</span>
                        <span className={cn('rounded-full px-3 py-1 font-semibold', STATUS_COLORS[project.status])}>
                          {statusLabel(project.status)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Scenes</span>
                        <span>{project.sceneCount ?? 0}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Modified</span>
                        <span>{formatTimestamp(project.lastModified)}</span>
                      </div>
                    </div>

                    {/* Progress bar */}
                    {typeof project.progress === 'number' && (
                      <div className="mb-4">
                        <div className="mb-1 flex items-center justify-between text-xs text-[#5d6796]">
                          <span>Progress</span>
                          <span>{project.progress}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#e1e6ff]">
                          <div
                            className="h-full rounded-full bg-[#2d6bff] transition-all"
                            style={{ width: `${project.progress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Tags */}
                    {project.tags && project.tags.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {project.tags.slice(0, 3).map((tag) => (
                          <span key={tag} className="rounded-full bg-[#eef2ff] px-3 py-1 text-[11px] font-semibold text-[#1d2d68]">
                            {tag}
                          </span>
                        ))}
                        {project.tags.length > 3 && (
                          <span className="rounded-full bg-[#eef2ff] px-3 py-1 text-[11px] font-semibold text-[#1d2d68]">
                            +{project.tags.length - 3}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-3">
                      <Button asChild variant="outline" className="flex-1 rounded-full border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]">
                        <Link href={`/editor/${project.id}`}>
                          <Edit className="mr-2 h-4 w-4" /> Open
                        </Link>
                      </Button>
                      <Button variant="ghost" className="rounded-full text-[#2d6bff] hover:bg-[#eef2ff]">
                        <Star className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>

        {/* Empty state */}
        {filteredAndSorted.length === 0 && (
          <div className="flex flex-col items-center gap-4 rounded-3xl border border-dashed border-[#cdd6ff] bg-[#f8faff] px-6 py-12 text-center text-sm text-[#576193]">
            <FolderOpen className="h-8 w-8 text-[#2d6bff]" />
            <p className="font-medium">No projects found</p>
            <p>Try adjusting your search or filters.</p>
            <Button asChild className="mt-4 rounded-full bg-[#2d6bff] text-white shadow-[0_16px_32px_rgba(45,107,255,0.28)] hover:brightness-105">
              <Link href="/editor/new">
                <Plus className="mr-2 h-4 w-4" /> Create your first project
              </Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
