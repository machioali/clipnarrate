"use client"

import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 max-w-screen-2xl items-center">
        <div className="mr-4 flex">
          <Link href="/" className="mr-6 flex items-center space-x-2">
            <Image
              src="/ClipNarrator_logo.png"
              alt="ClipNarrate logo"
              width={40}
              height={40}
              className="h-10 w-10"
            />
            <span className="font-bold sm:inline-block">
              <span className="text-primary">Clip</span>
              <span className="text-foreground">Narrate</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm md:flex">
            <Link
              href="/#features"
              className="text-muted-foreground/80 transition-colors hover:text-foreground"
            >
              Features
            </Link>
            <Link
              href="/pricing"
              className="text-muted-foreground/80 transition-colors hover:text-foreground"
            >
              Pricing
            </Link>
            <Link
              href="/#workflows"
              className="text-muted-foreground/80 transition-colors hover:text-foreground"
            >
              Workflows
            </Link>
            <Link
              href="/clips"
              className="text-muted-foreground/80 transition-colors hover:text-foreground"
            >
              Clips
            </Link>
            <Link
              href="/help"
              className="text-muted-foreground/80 transition-colors hover:text-foreground"
            >
              Help
            </Link>
          </nav>
        </div>
        <div className="flex flex-1 items-center justify-end space-x-2">
          <ThemeToggle />
          <Button variant="ghost" className="hidden sm:inline-flex">
            <Link href="/signin">Sign In</Link>
          </Button>
          <Button>
            <Link href="/signup">Sign Up</Link>
          </Button>
        </div>
      </div>
    </header>
  )
}
