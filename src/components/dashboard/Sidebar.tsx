'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import {
  LayoutDashboard, FolderOpen, Image as ImageIcon, FileText, Music,
  Wand2, Sparkles, Settings, Users, CreditCard, Bell, Brush, Layers, Scan, Clapperboard, Move3d, Film, LayoutGrid,
  HelpCircle, BookOpen, Plug, Download, MessageSquare, Megaphone,
  Mic, Mic2, Palette, Video, ChevronLeft, ChevronRight, Scissors,
} from 'lucide-react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

type NavItem = {
  label: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  badge?: string
  group: string
}

const NAV: NavItem[] = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard, group: 'Main' },
  { label: 'Cinematic Workspace', href: '/dashboard/workspace', icon: LayoutGrid, group: 'Main', badge: 'New' },
  { label: 'Projects', href: '/dashboard/projects', icon: FolderOpen, group: 'Main' },
  { label: 'Media Library', href: '/dashboard/media', icon: ImageIcon, group: 'Main' },
  { label: 'Templates', href: '/dashboard/templates', icon: FileText, group: 'Main' },
  { label: 'Audio', href: '/dashboard/audio', icon: Music, group: 'Playground' },
  { label: 'Text to Speech', href: '/dashboard/tts', icon: Megaphone, group: 'Playground', badge: 'New' },
  { label: 'Speech to Text', href: '/dashboard/stt', icon: Mic, group: 'Playground', badge: 'New' },
  { label: 'Text to Image', href: '/dashboard/tti', icon: Brush, group: 'Playground', badge: 'New' },
  { label: 'Image to Image', href: '/dashboard/iti', icon: Layers, group: 'Playground', badge: 'Beta' },
  { label: 'Image to Prompt', href: '/dashboard/itp', icon: Scan, group: 'Playground', badge: 'Beta' },
  { label: 'Create Clips Pipeline', href: '/dashboard/clip-pipeline', icon: Scissors, group: 'Playground', badge: 'New' },
  { label: 'Text to Video', href: '/dashboard/ttv', icon: Clapperboard, group: 'Playground', badge: 'Beta' },
  { label: 'Image to Video', href: '/dashboard/itv', icon: Move3d, group: 'Playground', badge: 'Beta' },
  { label: 'Video to Video', href: '/dashboard/vtv', icon: Film, group: 'Playground', badge: 'Beta' },
  { label: 'Caption Remover', href: '/dashboard/caption-remover', icon: Video, group: 'Playground', badge: 'New' },
  { label: 'Book Coach', href: '/dashboard/book-coach', icon: BookOpen, group: 'Playground', badge: 'New' },
  { label: 'Background Remover', href: '/dashboard/bg-remover', icon: ImageIcon, group: 'Playground', badge: 'New' },
  { label: 'Script to Storyboards', href: '/dashboard/sbs', icon: LayoutGrid, group: 'Playground', badge: 'New' },
  { label: 'Moodboard Composer', href: '/dashboard/mbc', icon: Palette, group: 'Playground', badge: 'New' },
  { label: 'Adaptive Voice Director', href: '/dashboard/avd', icon: Mic2, group: 'Playground', badge: 'New' },
  { label: 'Change Track Audio', href: '/dashboard/cta', icon: Video, group: 'Playground', badge: 'Beta' },
  { label: 'Smart Tools', href: '/dashboard/tools', icon: Wand2, group: 'Playground', badge: 'AI' },
  { label: 'Automations', href: '/dashboard/automations', icon: Sparkles, group: 'Playground', badge: 'Beta' },
  { label: 'Notifications', href: '/dashboard/notifications', icon: Bell, group: 'Workspace', badge: '3' },
  { label: 'Team', href: '/dashboard/team', icon: Users, group: 'Workspace' },
  { label: 'Billing', href: '/dashboard/billing', icon: CreditCard, group: 'Workspace' },
  { label: 'Settings', href: '/dashboard/settings', icon: Settings, group: 'Workspace' },
  { label: 'Help & Docs', href: '/dashboard/help', icon: HelpCircle, group: 'Support' },
  { label: 'Changelog', href: '/dashboard/changelog', icon: BookOpen, group: 'Support' },
  { label: 'Integrations', href: '/dashboard/integrations', icon: Plug, group: 'Support' },
  { label: 'Downloads', href: '/dashboard/downloads', icon: Download, group: 'Support' },
  { label: 'Feedback', href: '/dashboard/feedback', icon: MessageSquare, group: 'Support' },
]

function Group({ title, collapsed }: { title: string; collapsed: boolean }) {
  return (
    <div className={cn('px-3 pt-4 pb-2 text-[10px] uppercase tracking-[0.22em] text-white/45 transition-opacity', collapsed && 'opacity-0')}>
      {!collapsed && title}
    </div>
  )
}

export default function Sidebar() {
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  // Resizable width state
  const MIN_WIDTH = 280
  const MAX_WIDTH = 420
  const COLLAPSED_WIDTH = 80
  // Stable SSR default; we'll load the saved width on mount
  const [sidebarWidth, setSidebarWidth] = useState<number>(320)
  const resizingRef = useRef(false)
  const startXRef = useRef(0)
  const startWRef = useRef(0)

  const groupedNav = useMemo(() => {
    return Array.from(new Set(NAV.map((n) => n.group)))
  }, [])

  useEffect(() => {
    // Load persisted width once mounted to avoid SSR/client mismatch
    try {
      const raw = window.localStorage.getItem('dash_sidebar_w')
      if (raw) {
        const val = parseInt(raw, 10)
        if (!isNaN(val)) setSidebarWidth(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, val)))
      }
    } catch { }
  }, [])

  useEffect(() => {
    try { window.localStorage.setItem('dash_sidebar_w', String(sidebarWidth)) } catch { }
  }, [sidebarWidth])

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!resizingRef.current || collapsed) return
      const delta = e.clientX - startXRef.current
      const next = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWRef.current + delta))
      setSidebarWidth(next)
      e.preventDefault()
    }
    const onUp = () => { resizingRef.current = false; document.body.style.cursor = '' }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [collapsed])

  const beginResize: React.MouseEventHandler<HTMLDivElement> = (e) => {
    if (collapsed) return
    resizingRef.current = true
    startXRef.current = e.clientX
    startWRef.current = sidebarWidth
    document.body.style.cursor = 'col-resize'
    e.preventDefault()
  }

  return (
    <TooltipProvider delayDuration={120}>
      <aside
        data-collapsed={collapsed}
        className={cn(
          'relative flex h-full min-h-0 flex-col overflow-hidden border-r transition-[width] duration-200 ease-in-out',
          'glass-panel border-r border-border/40 text-foreground'
        )}
        style={{ width: collapsed ? COLLAPSED_WIDTH : sidebarWidth }}
      >
        {/* Brand + toggle */}
        <div className={cn('flex items-center border-b border-border/40 px-4 py-4', collapsed && 'justify-center px-2')}>
          <div className="relative flex w-full items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-blue-400 text-primary-foreground shadow-lg shadow-primary/20">
                <span className="text-sm font-bold">CN</span>
              </div>
              {!collapsed && (
                <div>
                  <div className="text-sm font-bold leading-tight tracking-wide text-foreground">ClipNarrate</div>
                  <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground font-medium">Creative Suite</div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="ml-2 inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/50 text-muted-foreground transition hover:bg-accent hover:text-foreground"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* New project CTA */}
        <div className={cn('px-4 py-3', collapsed && 'px-2')}>
          <Link
            href="/editor/new"
            className={cn(
              'flex items-center justify-center rounded-xl bg-[#2d6bff] px-3 py-2 text-[13px] font-semibold text-white shadow transition hover:brightness-110',
              collapsed && 'px-0'
            )}
          >
            {collapsed ? '+' : 'New Project'}
          </Link>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-scroll pb-4 pr-1" aria-label="Primary">
          {groupedNav.map((group) => (
            <div key={group} className="mb-2">
              <Group title={group} collapsed={collapsed} />
              <ul className={cn('space-y-1 px-2', collapsed && 'px-1')}>
                {NAV.filter((n) => n.group === group).map((item) => {
                  const Icon = item.icon
                  const active = pathname === item.href || pathname.startsWith(item.href + '/')

                  const linkContent = (
                    <Link
                      href={item.href}
                      className={cn(
                        'group flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-0',
                        collapsed && 'justify-center px-0',
                        active
                          ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/25'
                          : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                      )}
                      aria-current={active ? 'page' : undefined}
                    >
                      <Icon className={cn('h-4 w-4 flex-shrink-0 transition-colors', active ? 'text-primary-foreground' : 'text-muted-foreground group-hover:text-foreground')} />
                      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                      {item.badge && !collapsed && (
                        <span className="rounded-md bg-accent/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-foreground border border-border/50">
                          {item.badge}
                        </span>
                      )}
                      {item.badge && collapsed && (
                        <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground border border-background">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  )

                  return (
                    <li key={item.href} className="relative">
                      {collapsed ? (
                        <Tooltip>
                          <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                          <TooltipContent side="right" className="bg-white text-slate-900 border border-slate-200">
                            {item.label}
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        linkContent
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Workspace footer */}
        <div className={cn('border-t border-border/40 px-3 py-3', collapsed && 'px-2')}>
          <button
            type="button"
            className={cn(
              'flex w-full items-center gap-3 rounded-xl border border-border/50 bg-card/50 px-3 py-2 text-left text-[12px] text-muted-foreground transition hover:bg-accent hover:text-foreground',
              collapsed && 'justify-center px-0'
            )}
            aria-label="Open workspace switcher"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-blue-400 text-[11px] font-bold text-primary-foreground shadow-md">
              ST
            </div>
            {!collapsed && (
              <div className="flex flex-col">
                <span className="font-medium text-foreground">Studio Team</span>
                <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground/70">Workspace</span>
              </div>
            )}
            {!collapsed && <ChevronRight className="ml-auto h-4 w-4 text-muted-foreground/50" />}
          </button>
          {!collapsed && (
            <div className="mt-3 text-[10px] uppercase tracking-[0.2em] text-muted-foreground/40 font-medium">
              © {new Date().getFullYear()} ClipNarrate
            </div>
          )}
        </div>

        {/* Resize handle */}
        <div
          className="absolute right-0 top-0 h-full w-1 cursor-col-resize bg-transparent hover:bg-slate-300/60"
          onMouseDown={beginResize}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize dashboard sidebar"
        />
      </aside>
    </TooltipProvider>
  )
}
