'use client';

import { useEffect, useState } from 'react';
import { doc, getDoc, onSnapshot, collection, getDocs, type Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Download,
  Share2,
  Edit3,
  Play,
  Pause,
  ArrowLeft,
  Sparkles,
  Clock,
  TrendingUp,
  Copy,
  CheckCircle,
  Film,
  Wand2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface Clip {
  startSec: number;
  endSec: number;
  finalScore?: number;
  reason?: string;
  enhancements?: {
    voiceover?: string;
    captions?: string[];
    effects?: string[];
    sound?: string;
  };
  videoUrl: string;
  publicId: string;
  captionsUrl?: string | null;
}

interface Project {
  id: string;
  name: string;
  prompt: string;
  videoUrl: string;
  status: string;
  clips?: Clip[];
  structuredClips?: Clip[];
  renderedClips?: Clip[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export default function ClipsPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.projectId as string;
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedClip, setSelectedClip] = useState<number | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const clipsList: Clip[] = project?.renderedClips && project.renderedClips.length > 0
    ? project.renderedClips
    : project?.clips && project.clips.length > 0
      ? project.clips
      : project?.structuredClips && project.structuredClips.length > 0
        ? project.structuredClips
        : []

  const resolveClipVideoUrl = (clip: Partial<Clip>): string => {
    if (typeof clip.videoUrl === 'string' && clip.videoUrl.length > 0) return clip.videoUrl
    if (typeof clip.publicId !== 'string' || clip.publicId.length === 0) return ''
    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
    if (typeof cloudName !== 'string' || cloudName.length === 0) return ''
    return `https://res.cloudinary.com/${cloudName}/video/upload/${clip.publicId}.mp4`
  }

  useEffect(() => {
    if (!projectId) return;

    const projectRef = doc(db, 'editorProjects', projectId);

    // Get initial data
    getDoc(projectRef).then(async (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as Project;
        // If structuredClips is missing but we have a count, fetch from sub-collection
        if (!data.structuredClips && (data as any).structuredClipsCount > 0) {
          const clipsCol = collection(projectRef, 'clips');
          const clipsSnap = await getDocs(clipsCol);
          const clips = clipsSnap.docs.map(d => d.data() as Clip);
          // Sort presumably by index or startSec if needed, but docs are clip_0, clip_1... order might vary in query
          // Let's sort by startSec just in case
          clips.sort((a, b) => a.startSec - b.startSec);
          data.structuredClips = clips;
        }
        setProject({ id: docSnap.id, ...data });
      } else {
        console.error('Project not found');
        router.push('/');
      }
      setLoading(false);
    });

    // Listen for real-time updates
    const unsubscribe = onSnapshot(projectRef, async (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as Project;
        if (!data.structuredClips && (data as any).structuredClipsCount > 0) {
          // We could listen to subcollection too, but for now just one-off fetch on update is okay-ish 
          // or just rely on the initial fetch if it changes rarely. 
          // Better: fetch subcollection again.
          const clipsCol = collection(projectRef, 'clips');
          getDocs(clipsCol).then(clipsSnap => {
            const clips = clipsSnap.docs.map(d => d.data() as Clip);
            clips.sort((a, b) => a.startSec - b.startSec);
            setProject(prev => prev ? { ...prev, ...data, structuredClips: clips } : { id: docSnap.id, ...data, structuredClips: clips } as Project);
          });
        } else {
          setProject({ id: docSnap.id, ...data } as Project);
        }
      }
    });

    return () => unsubscribe();
  }, [projectId, router]);

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const downloadClip = async (publicId: string, filename: string) => {
    try {
      toast.loading('Preparing download...');
      const response = await fetch(`/api/download?publicId=${publicId}`);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('Download started!');
    } catch (error) {
      console.error('Download failed:', error);
      toast.error('Download failed');
    }
  };

  const downloadLocalClip = async (clip: Clip, filename: string) => {
    try {
      const url = resolveClipVideoUrl(clip)
      if (!url) {
        toast.error('Missing clip URL')
        return
      }
      toast.loading('Preparing download...')
      const response = await fetch(url)
      if (!response.ok) throw new Error(`Download failed: ${response.status}`)
      const blob = await response.blob()
      const objectUrl = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.style.display = 'none'
      a.href = objectUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(objectUrl)
      document.body.removeChild(a)
      toast.success('Download started!')
    } catch (e) {
      console.error('Local download failed:', e)
      toast.error('Download failed')
    }
  }

  const copyClipLink = (clip: Clip, index: number) => {
    const resolvedVideoUrl = resolveClipVideoUrl(clip);
    if (resolvedVideoUrl) {
      navigator.clipboard.writeText(resolvedVideoUrl);
      setCopiedIndex(index);
      toast.success('Link copied to clipboard!');
      setTimeout(() => setCopiedIndex(null), 2000);
    }
  };

  const handleEditClip = (index: number) => {
    router.push(`/editor/${projectId}?clip=${index}`);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
            className="mx-auto mb-4"
          >
            <Sparkles className="h-12 w-12 text-primary" />
          </motion.div>
          <p className="font-medium text-muted-foreground">Loading your clips...</p>
        </motion.div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Card className="max-w-md border-border/50 bg-card/95 shadow-xl backdrop-blur-sm">
          <CardContent className="p-8 text-center">
            <Film className="mx-auto mb-4 h-16 w-16 text-muted-foreground/50" />
            <p className="mb-4 font-medium text-foreground">Project not found</p>
            <Button onClick={() => router.push('/')} variant="default">
              Go Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors">
      <div className="mx-auto max-w-7xl p-6 lg:p-10">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-10"
        >
          <div className="mb-8 flex items-center justify-between">
            <div className="flex items-start gap-5">
              <Button
                variant="outline"
                size="icon"
                onClick={() => router.push('/')}
                className="rounded-full border-border/50 bg-card/50 backdrop-blur-sm hover:bg-card"
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <div className="space-y-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  {project.name || 'Your Clips'}
                </h1>
                <p className="max-w-xl text-muted-foreground line-clamp-2">{project.prompt}</p>
              </div>
            </div>
            <Button
              onClick={() => router.push('/')}
              className="hidden bg-primary shadow-lg shadow-primary/25 transition-transform hover:scale-105 hover:brightness-110 sm:flex"
            >
              <Sparkles className="mr-2 h-4 w-4" />
              New Project
            </Button>
          </div>

          {/* Stats Bar */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card className="border-border/50 bg-card/50 shadow-sm transition-all hover:bg-card hover:shadow-md">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Film className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Clips</p>
                  <p className="text-3xl font-bold text-foreground">
                    {project.renderedClips?.length || project.clips?.length || project.structuredClips?.length || 0}
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card className="border-border/50 bg-card/50 shadow-sm transition-all hover:bg-card hover:shadow-md">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-green-500/10 text-green-500">
                  <TrendingUp className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Avg Score</p>
                  <p className="text-3xl font-bold text-foreground">
                    {(() => {
                      const clips = project.clips || project.renderedClips || project.structuredClips || []
                      return clips.length ? Math.round(clips.reduce((acc, c) => acc + (c.finalScore || 0), 0) / clips.length) : 0
                    })()}%
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card className="border-border/50 bg-card/50 shadow-sm transition-all hover:bg-card hover:shadow-md">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-500/10 text-purple-500">
                  <Clock className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Duration</p>
                  <p className="text-3xl font-bold text-foreground">
                    {(() => {
                      const clips = project.clips || project.renderedClips || project.structuredClips || []
                      const total = clips.reduce((acc, c) => acc + (c.endSec - c.startSec), 0)
                      return Math.round(total)
                    })()}s
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </motion.div>

        {/* Clips Grid */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {clipsList.map((clip, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              whileHover={{ y: -8 }}
              className="group"
            >
              <Card className="overflow-hidden border-border/50 bg-card shadow-sm transition-all duration-300 hover:border-primary/50 hover:shadow-2xl hover:shadow-primary/10">
                {/* Video Player */}
                <div className="relative aspect-[9/16] bg-black">
                  {(() => {
                    const resolvedVideoUrl = resolveClipVideoUrl(clip)
                    if (typeof resolvedVideoUrl === 'string' && resolvedVideoUrl.length > 0) {
                      return (
                        <>
                          <video
                            key={resolvedVideoUrl}
                            className="h-full w-full object-cover"
                            controls
                            preload="metadata"
                            src={resolvedVideoUrl}
                            onError={() => {
                              console.error('[clips] failed to load clip video', {
                                index,
                                videoUrl: resolvedVideoUrl,
                                clip,
                              })
                            }}
                          >
                            {(clip as any)?.captionsUrl ? (
                              <track
                                kind="subtitles"
                                src={(clip as any).captionsUrl}
                                srcLang="en"
                                label="English"
                                default
                              />
                            ) : null}
                          </video>
                          {/* Hover Overlay */}
                          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                            <div className="pointer-events-auto scale-90 transition-transform duration-200 group-hover:scale-100">
                              <Button
                                size="lg"
                                className="h-14 w-14 rounded-full bg-white/20 text-white shadow-xl backdrop-blur-md hover:bg-white/30 hover:scale-110"
                                onClick={() => setSelectedClip(index)}
                              >
                                <Play className="ml-1 h-6 w-6 fill-current" />
                              </Button>
                            </div>
                          </div>
                        </>
                      )
                    }
                    return (
                      <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground/60">
                        Missing clip video URL
                      </div>
                    )
                  })()}
                </div>

                {/* Clip Info */}
                <CardContent className="p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary">
                      Clip {index + 1}
                    </Badge>
                    <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{formatTime(clip.startSec)} - {formatTime(clip.endSec)}</span>
                    </div>
                  </div>

                  {(typeof clip.finalScore === 'number' || (clip as any)?.reason) ? (
                    <div className="mb-5 space-y-2 rounded-lg border border-border/50 bg-secondary/5 p-3">
                      {typeof clip.finalScore === 'number' ? (
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-muted-foreground">Score</span>
                          <span className="text-sm font-bold text-foreground">{Math.round(clip.finalScore)}/100</span>
                        </div>
                      ) : null}
                      {typeof (clip as any)?.reason === 'string' && String((clip as any).reason).includes('fallback:') ? (
                        <Badge variant="secondary" className="w-fit bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          Fallback Reason
                        </Badge>
                      ) : null}
                      {(clip as any)?.reason ? (
                        <div className="text-xs leading-relaxed text-muted-foreground line-clamp-2">
                          {(clip as any).reason}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Actions */}
                  <div className="flex gap-2.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 bg-card hover:bg-secondary/50"
                      onClick={() => copyClipLink(clip, index)}
                    >
                      {copiedIndex === index ? <CheckCircle className="mr-2 h-3.5 w-3.5 text-green-500" /> : <Copy className="mr-2 h-3.5 w-3.5" />}
                      {copiedIndex === index ? 'Copied' : 'Link'}
                    </Button>
                    <Button
                      size="sm"
                      className="flex-1 shadow-sm"
                      onClick={() => handleEditClip(index)}
                    >
                      <Edit3 className="mr-2 h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="border border-border/50 px-2.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                      onClick={() => downloadLocalClip(clip, `clip_${projectId}_${index + 1}.mp4`)}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}

        </motion.div>

        {/* Empty State */}
        {(!project.clips?.length && !project.structuredClips?.length && !project.renderedClips?.length) && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="py-24 text-center"
          >
            <div className="mx-auto max-w-md rounded-[2rem] border border-border/50 bg-card/50 p-10 shadow-xl backdrop-blur-sm">
              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-secondary/50">
                <Film className="h-10 w-10 text-muted-foreground/50" />
              </div>
              <h3 className="mb-3 text-2xl font-semibold text-foreground">
                No clips yet
              </h3>
              <p className="mb-8 text-muted-foreground">
                Your clips are still being processed by the AI pipeline. This usually takes just 1-2 minutes.
              </p>
              <Button
                onClick={() => router.push(`/editor/${projectId}`)}
                className="w-full bg-primary py-6 text-lg shadow-lg shadow-primary/25 transition-transform hover:scale-105"
              >
                Go to Editor
              </Button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
