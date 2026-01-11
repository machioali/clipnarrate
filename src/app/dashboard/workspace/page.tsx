import React from 'react'
import Link from 'next/link'
import { ArrowRight, Clapperboard, FolderOpen, LayoutGrid, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

export default function CinematicWorkspacePage() {
  return (
    <div className="min-h-screen bg-[#f4f6ff] px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-8">
        <header className="rounded-3xl border border-[#dfe6ff] bg-white/90 px-6 py-8 shadow-[0_24px_48px_rgba(45,107,255,0.1)] backdrop-blur">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#e8f0ff] px-3 py-1 text-xs font-semibold text-[#2d6bff]">
                <LayoutGrid className="h-4 w-4" />
                Cinematic Workspace
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-[#14204b] sm:text-4xl">
                Build cinematic projects in one unified workflow
              </h1>
              <p className="text-sm leading-relaxed text-[#516097]">
                This page is your hub for the larger platform modules (scene generation, sequencing, camera, effects). It’s a
                clean starter—ready for you to expand without clutter.
              </p>
              <div className="flex flex-wrap gap-3 text-sm text-[#516097]">
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Sparkles className="h-4 w-4 text-[#2d6bff]" /> AI-assisted creation
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <Clapperboard className="h-4 w-4 text-[#2d6bff]" /> Sequencing & storyboards
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#eef2ff] px-3 py-2">
                  <FolderOpen className="h-4 w-4 text-[#2d6bff]" /> Project-first navigation
                </span>
              </div>
            </div>

            <div className="grid w-full max-w-sm gap-4 rounded-2xl border border-[#2d6bff]/15 bg-gradient-to-br from-white to-[#f4f7ff] p-5 text-sm text-[#1c2451]">
              <div className="flex items-center justify-between">
                <span>Recommended next</span>
                <span className="text-lg font-semibold text-[#2d6bff]">TTI</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Render mode</span>
                <span className="text-lg font-semibold">Draft</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Workflow</span>
                <span className="text-lg font-semibold">Scene → Sequence</span>
              </div>
              <div className="flex gap-3">
                <Button asChild className="flex-1 rounded-full bg-[#2d6bff] text-white shadow-[0_16px_32px_rgba(45,107,255,0.28)] hover:brightness-105">
                  <Link href="/dashboard/projects">
                    Open projects <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-3">
          <Card className="rounded-3xl border border-[#dde4ff] bg-white shadow-[0_18px_32px_rgba(15,23,42,0.08)]">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 text-[#14204b]">
                <Sparkles className="h-5 w-5 text-[#2d6bff]" />
                <h2 className="text-lg font-semibold">AI Scene Generation</h2>
              </div>
              <p className="mt-2 text-sm text-[#5a6696]">
                Generate scenes from prompts and refine individual elements without losing the whole scene.
              </p>
              <div className="mt-4 flex gap-3">
                <Button asChild variant="outline" className="rounded-full border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]">
                  <Link href="/dashboard/tti">Start with Text to Image</Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-3xl border border-[#dde4ff] bg-white shadow-[0_18px_32px_rgba(15,23,42,0.08)]">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 text-[#14204b]">
                <Clapperboard className="h-5 w-5 text-[#2d6bff]" />
                <h2 className="text-lg font-semibold">Sequencing & Transitions</h2>
              </div>
              <p className="mt-2 text-sm text-[#5a6696]">
                Organize scenes into a narrative flow with cinematic transitions and pacing controls.
              </p>
              <div className="mt-4 flex gap-3">
                <Button asChild variant="outline" className="rounded-full border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]">
                  <Link href="/dashboard/ttv">Explore Text to Video</Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-3xl border border-[#dde4ff] bg-white shadow-[0_18px_32px_rgba(15,23,42,0.08)]">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 text-[#14204b]">
                <FolderOpen className="h-5 w-5 text-[#2d6bff]" />
                <h2 className="text-lg font-semibold">Project Hub</h2>
              </div>
              <p className="mt-2 text-sm text-[#5a6696]">
                Keep assets, drafts, and outputs organized per project. Ideal for iterative cinematic pipelines.
              </p>
              <div className="mt-4 flex gap-3">
                <Button asChild variant="outline" className="rounded-full border-[#cdd6ff] text-[#1d2d68] hover:bg-[#eef2ff]">
                  <Link href="/dashboard/projects">Go to Projects</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  )
}
