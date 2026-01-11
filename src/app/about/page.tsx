import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full px-6 lg:px-16 xl:px-24 py-16">
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl mb-6">About ClipNarrate</h1>
        <div className="grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)]">
          <Card>
            <CardHeader>
              <CardTitle>Built for modern video creators</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground">
              <p>
                ClipNarrate is an AI‑assisted workspace for turning long‑form content into short, engaging
                commentary clips. It is designed for YouTube creators, editors, agencies, and educators who want to
                ship more content without spending all day in the timeline.
              </p>
              <p>
                Upload a video or paste a link, describe the style you want, and ClipNarrate helps you discover
                hooks, generate commentary ideas, and prepare ready‑to‑export clips.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>What you can do with ClipNarrate</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground space-y-2">
              <ul className="list-disc pl-5 space-y-1">
                <li>Turn podcasts, interviews, and tutorials into short commentary clips.</li>
                <li>Generate script ideas and talking points for reaction or explainer content.</li>
                <li>Export clips that are ready for YouTube, TikTok, Reels, and Shorts.</li>
              </ul>
              <p className="pt-3">
                Ready to try it?{' '}
                <Link href="/" className="text-primary hover:underline">
                  Go back to the home page
                </Link>{' '}
                and start from a video.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

