'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AnimatePresence, motion } from 'framer-motion';

import { HeroSection } from '@/components/home/HeroSection';
import { VideoInputSection } from '@/components/home/VideoInputSection';
import { PromptInputSection } from '@/components/home/PromptInputSection';
import { FeaturesGrid } from '@/components/home/FeaturesGrid';
import { TestimonialsSection } from '@/components/home/TestimonialsSection';
import { Footer } from '@/components/home/Footer';
import { validateVideoUrl } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

export default function HomePage() {
  const router = useRouter();

  // Application State
  const [videoSource, setVideoSource] = useState<'upload' | 'url' | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [isCreating, setIsCreating] = useState(false);

  // Handlers
  const handleFileSelect = (file: File) => {
    setUploadedFile(file);
    setVideoSource('upload');
    setVideoUrl(URL.createObjectURL(file)); // For preview if needed
    toast.success("File selected! Now describe your style.");
    // Smooth scroll to prompt section
    setTimeout(() => {
      document.getElementById('prompt-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 500);
  };

  const handleUrlSubmit = async (url: string) => {
    if (!validateVideoUrl(url)) {
      toast.error('Please enter a valid YouTube, TikTok, or Instagram URL');
      return;
    }

    // Optional: Resolve video metadata here if needed for preview
    // For now, we trust the URL and move forward
    setVideoUrl(url);
    setVideoSource('url');
    toast.success("Link accepted! Now describe your style.");

    setTimeout(() => {
      document.getElementById('prompt-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 500);
  };

  const handleCreateProject = async (prompt: string) => {
    setIsCreating(true);
    let finalVideoUrl = videoUrl;
    let uploadedLocalFile: string | null = null;

    try {
      // 1. Upload File if needed
      if (videoSource === 'upload' && uploadedFile) {
        const formData = new FormData();
        formData.append('file', uploadedFile);

        const uploadRes = await fetch('/api/upload', { method: 'POST', body: formData });
        if (!uploadRes.ok) throw new Error('Upload failed');

        const uploadData = await uploadRes.json();
        finalVideoUrl = uploadData.videoUrl || uploadData.uploadResult?.secure_url;
        uploadedLocalFile = uploadData.file;

        if (!finalVideoUrl) throw new Error('No video URL returned');
      }

      // 2. Create Project
      const projectRes = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          videoUrl: finalVideoUrl,
          preferredMode: 'fast' // Defaulting to fast mode for the new UI flow
        }),
      });

      if (!projectRes.ok) throw new Error('Failed to create project');

      const { projectId } = await projectRes.json();

      // 3. Background Upload (Cloudinary)
      if (uploadedLocalFile) {
        fetch('/api/upload-to-cloudinary', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ file: uploadedLocalFile, projectId }),
        });
      }

      // 4. Redirect
      toast.success("Project created! Taking you to the editor...");
      router.push(`/processing/${projectId}`);

    } catch (error) {
      console.error(error);
      toast.error("Something went wrong. Please try again.");
      setIsCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-background relative selection:bg-primary/30">

      {/* Background Ambience */}
      <div className="fixed inset-0 bg-[url('/grid-pattern.svg')] opacity-[0.02] pointer-events-none" />

      <main className="flex flex-col relative z-10">
        <HeroSection />

        <div id="video-input" className="relative z-20">
          <VideoInputSection
            onFileSelect={handleFileSelect}
            onUrlSubmit={handleUrlSubmit}
            isLoading={false}
          />
        </div>

        {/* Progressive Disclosure: Prompt Input */}
        <AnimatePresence>
          {videoSource && (
            <motion.div
              id="prompt-section"
              initial={{ opacity: 0, height: 0, scale: 0.9 }}
              animate={{ opacity: 1, height: 'auto', scale: 1 }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.5, type: 'spring' }}
            >
              <PromptInputSection
                onPromptSubmit={handleCreateProject}
                isCreating={isCreating}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <FeaturesGrid />

        <TestimonialsSection />
      </main>

      <Footer />

      {/* Loading Overlay */}
      {isCreating && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-md flex items-center justify-center flex-col gap-4">
          <Loader2 className="w-12 h-12 text-primary animate-spin" />
          <p className="text-xl font-medium animate-pulse">Forging your video...</p>
        </div>
      )}
    </div>
  );
}
