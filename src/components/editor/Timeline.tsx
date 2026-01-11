import React, { useMemo, useRef, useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

export type TimelineItem = {
  id: string
  start: number // seconds
  end: number // seconds
  color?: string
  label?: string
}

export type TimelineTrack = {
  id: string
  type: 'video' | 'audio' | 'captions' | 'effects'
  items: TimelineItem[]
}

type Props = {
  duration: number // seconds
  currentTime: number // seconds
  onSeek: (time: number) => void
  tracks: TimelineTrack[]
}

// Basic constants for layout
const ROW_HEIGHT = 64
const RULER_HEIGHT = 28
const PLAYHEAD_COLOR = '#2d6bff'

export default function Timeline({ duration, currentTime, onSeek, tracks }: Props) {
  const [pixelsPerSecond, setPixelsPerSecond] = useState(120) // zoom factor
  const [scrollLeft, setScrollLeft] = useState(0)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const isScrubbingRef = useRef(false)

  const totalWidth = useMemo(() => Math.max(1, duration) * pixelsPerSecond, [duration, pixelsPerSecond])
  const playheadX = Math.max(0, Math.min(totalWidth, currentTime * pixelsPerSecond))

  const tickEvery = useMemo(() => {
    // choose tick spacing based on zoom
    if (pixelsPerSecond >= 200) return 0.5
    if (pixelsPerSecond >= 120) return 1
    if (pixelsPerSecond >= 60) return 2
    if (pixelsPerSecond >= 30) return 5
    return 10
  }, [pixelsPerSecond])

  const ticks = useMemo(() => {
    const out: { x: number; label: string; major: boolean }[] = []
    const step = tickEvery
    const majorEvery = step * 5
    for (let t = 0; t <= duration; t += step) {
      const x = t * pixelsPerSecond
      const major = Math.abs((t % majorEvery)) < 1e-6
      const m = Math.floor(t / 60)
      const s = Math.round(t % 60)
      const label = `${m}:${String(s).padStart(2, '0')}`
      out.push({ x, label, major })
    }
    return out
  }, [duration, pixelsPerSecond, tickEvery])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        const factor = e.deltaY > 0 ? 0.9 : 1.1
        setPixelsPerSecond((z) => Math.max(20, Math.min(600, z * factor)))
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const onRulerMouseDown: React.MouseEventHandler<HTMLDivElement> = (e) => {
    isScrubbingRef.current = true
    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect()
    const x = e.clientX - rect.left + e.currentTarget.scrollLeft
    const t = Math.max(0, Math.min(duration, x / pixelsPerSecond))
    onSeek(t)
  }
  useEffect(() => {
    const up = () => { isScrubbingRef.current = false }
    const move = (e: MouseEvent) => {
      if (!isScrubbingRef.current) return
      const el = containerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const x = e.clientX - rect.left + el.scrollLeft
      const t = Math.max(0, Math.min(duration, x / pixelsPerSecond))
      onSeek(t)
    }
    window.addEventListener('mouseup', up)
    window.addEventListener('mousemove', move)
    return () => {
      window.removeEventListener('mouseup', up)
      window.removeEventListener('mousemove', move)
    }
  }, [duration, pixelsPerSecond, onSeek])

  return (
    <div className="w-full rounded-xl border border-white/10 bg-white/5 text-white" style={{ backdropFilter: 'saturate(120%) blur(2px)' }}>
      {/* Controls */}
      <div className="flex items-center justify-between px-3 py-2 text-xs text-white/70">
        <div className="flex items-center gap-2">
          <span>Zoom</span>
          <input
            type="range"
            min={20}
            max={600}
            value={pixelsPerSecond}
            onChange={(e) => setPixelsPerSecond(parseInt(e.target.value, 10))}
          />
        </div>
        <div className="tabular-nums text-white/60">{Math.floor(currentTime/60)}:{String(Math.floor(currentTime%60)).padStart(2,'0')} / {Math.floor(duration/60)}:{String(Math.floor(duration%60)).padStart(2,'0')}</div>
      </div>
      {/* Ruler + tracks */}
      <div
        ref={containerRef}
        className="relative h-[300px] overflow-auto border-t border-white/10"
        onScroll={(e) => setScrollLeft((e.currentTarget as HTMLDivElement).scrollLeft)}
      >
        {/* RULER */}
        <div
          className="sticky top-0 z-10 h-[28px] border-b border-white/10 bg-[#0a162c]"
          onMouseDown={onRulerMouseDown}
        >
          <div className="relative" style={{ width: totalWidth }}>
            {ticks.map((t, i) => (
              <div key={i} className="absolute top-0 h-full" style={{ left: t.x }}>
                <div className={cn('w-px', t.major ? 'h-5 bg-white/50' : 'h-4 bg-white/25')} />
                {t.major && (
                  <div className="-ml-3 mt-[-2px] text-[10px] text-white/70">{t.label}</div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* TRACKS */}
        <div className="relative" style={{ width: totalWidth }}>
          {tracks.map((track, ti) => (
            <div key={track.id} className="relative border-b border-white/10" style={{ height: ROW_HEIGHT }}>
              <div className="absolute left-2 top-2 text-[10px] uppercase tracking-wider text-white/40">{track.type}</div>
              {track.items.map((it) => {
                const left = it.start * pixelsPerSecond
                const width = Math.max(2, (it.end - it.start) * pixelsPerSecond)
                return (
                  <div
                    key={it.id}
                    className="absolute top-6 h-8 rounded-md border border-white/20 bg-white/10 text-xs text-white/80"
                    style={{ left, width }}
                    title={it.label || `${it.start.toFixed(2)}s - ${it.end.toFixed(2)}s`}
                  >
                    <div className="px-2 py-1 truncate">{it.label ?? 'Clip'}</div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>

        {/* PLAYHEAD */}
        <div className="pointer-events-none absolute top-0 h-full" style={{ left: playheadX }}>
          <div className="h-[28px] w-px bg-[rgba(45,107,255,0.7)]" />
          <div className="h-[272px] w-px bg-[rgba(45,107,255,0.35)]" />
        </div>
      </div>
    </div>
  )
}
