'use client';

import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, Link as LinkIcon, Youtube, FileVideo, X, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type ClassValue } from 'clsx';
import { toast } from 'sonner';

interface VideoInputSectionProps {
    onFileSelect: (file: File) => void;
    onUrlSubmit: (url: string) => void;
    isLoading?: boolean;
}

export function VideoInputSection({ onFileSelect, onUrlSubmit, isLoading }: VideoInputSectionProps) {
    const [activeTab, setActiveTab] = useState<'upload' | 'url'>('upload');
    const [dragActive, setDragActive] = useState(false);
    const [urlInput, setUrlInput] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    const handleDrag = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === "dragenter" || e.type === "dragover") {
            setDragActive(true);
        } else if (e.type === "dragleave") {
            setDragActive(false);
        }
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);

        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            const file = e.dataTransfer.files[0];
            if (file.type.startsWith('video/')) {
                onFileSelect(file);
            } else {
                toast.error('Please upload a video file');
            }
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        e.preventDefault();
        if (e.target.files && e.target.files[0]) {
            onFileSelect(e.target.files[0]);
        }
    };

    const handleSubmitUrl = (e: React.FormEvent) => {
        e.preventDefault();
        if (!urlInput.trim()) return;
        onUrlSubmit(urlInput);
    };

    return (
        <section className="w-full max-w-4xl mx-auto px-4 -mt-20 relative z-20">
            <div className="glass-panel rounded-3xl p-2 sm:p-3 shadow-2xl bg-white/80 dark:bg-slate-900/80">
                {/* Tab Switcher */}
                <div className="flex p-1 bg-muted/50 rounded-2xl mb-6 relative">
                    <motion.div
                        className="absolute top-1 bottom-1 bg-white dark:bg-slate-800 rounded-xl shadow-sm z-0"
                        animate={{
                            left: activeTab === 'upload' ? '4px' : '50%',
                            width: 'calc(50% - 4px)',
                            x: activeTab === 'upload' ? 0 : 0
                        }}
                        transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    />
                    <button
                        onClick={() => setActiveTab('upload')}
                        className={cn(
                            "flex-1 relative z-10 py-3 text-sm font-semibold transition-colors duration-200 flex items-center justify-center gap-2 rounded-xl",
                            activeTab === 'upload' ? "text-primary" : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <Upload className="w-4 h-4" /> Upload File
                    </button>
                    <button
                        onClick={() => setActiveTab('url')}
                        className={cn(
                            "flex-1 relative z-10 py-3 text-sm font-semibold transition-colors duration-200 flex items-center justify-center gap-2 rounded-xl",
                            activeTab === 'url' ? "text-primary" : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <LinkIcon className="w-4 h-4" /> Import from URL
                    </button>
                </div>

                {/* Content Area */}
                <div className="min-h-[300px] flex items-center justify-center relative overflow-hidden rounded-2xl border border-dashed border-border bg-muted/20">
                    <AnimatePresence mode="wait">
                        {activeTab === 'upload' ? (
                            <motion.div
                                key="upload"
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                transition={{ duration: 0.2 }}
                                className="absolute inset-0 flex flex-col items-center justify-center"
                                onDragEnter={handleDrag}
                                onDragLeave={handleDrag}
                                onDragOver={handleDrag}
                                onDrop={handleDrop}
                            >
                                <input
                                    ref={inputRef}
                                    type="file"
                                    className="hidden"
                                    accept="video/*"
                                    onChange={handleChange}
                                />
                                <div className={cn(
                                    "w-full h-full flex flex-col items-center justify-center transition-all duration-300",
                                    dragActive ? "bg-primary/10 ring-4 ring-inset ring-primary/20" : ""
                                )}>
                                    <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mb-6 animate-float">
                                        <FileVideo className="w-8 h-8 text-primary" />
                                    </div>
                                    <h3 className="text-xl font-semibold mb-2">Drag & Drop Video Here</h3>
                                    <p className="text-muted-foreground text-sm mb-6 text-center max-w-xs">
                                        Supports MP4, MOV, AVI up to 500MB
                                    </p>
                                    <Button
                                        onClick={() => inputRef.current?.click()}
                                        className="rounded-full px-8 shadow-lg shadow-primary/20"
                                    >
                                        Browse Files
                                    </Button>
                                </div>
                            </motion.div>
                        ) : (
                            <motion.div
                                key="url"
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                transition={{ duration: 0.2 }}
                                className="absolute inset-0 flex flex-col items-center justify-center p-8 w-full max-w-lg mx-auto"
                            >
                                <div className="w-20 h-20 rounded-full bg-red-500/10 flex items-center justify-center mb-6 animate-float">
                                    <Youtube className="w-8 h-8 text-red-500" />
                                </div>
                                <h3 className="text-xl font-semibold mb-2">Import from Socials</h3>
                                <p className="text-muted-foreground text-sm mb-8 text-center">
                                    Paste a link from YouTube, TikTok, or Instagram
                                </p>
                                <form onSubmit={handleSubmitUrl} className="flex gap-2 w-full">
                                    <Input
                                        placeholder="https://www.youtube.com/watch?v=..."
                                        className="h-12 rounded-xl bg-background/50 backdrop-blur-sm shadow-sm"
                                        value={urlInput}
                                        onChange={(e) => setUrlInput(e.target.value)}
                                    />
                                    <Button
                                        type="submit"
                                        size="lg"
                                        className="h-12 px-6 rounded-xl shadow-lg"
                                        disabled={isLoading}
                                    >
                                        {isLoading ? 'Loading...' : 'Import'}
                                    </Button>
                                </form>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </section>
    );
}
