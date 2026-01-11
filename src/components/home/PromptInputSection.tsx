'use client';

import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, ArrowRight, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { fadeInUp } from '@/lib/animations';
import { Textarea } from '@/components/ui/textarea'; // Assuming simple textarea wrapping or use native
import { toast } from 'sonner';

interface PromptInputSectionProps {
    onPromptSubmit: (prompt: string) => void;
    isCreating: boolean;
}

export function PromptInputSection({ onPromptSubmit, isCreating }: PromptInputSectionProps) {
    const [prompt, setPrompt] = useState('');
    const [isEnhancing, setIsEnhancing] = useState(false);

    const handleEnhance = async () => {
        if (!prompt.trim()) {
            toast.error("Tell us a little bit first, then we'll enhance it!");
            return;
        }
        setIsEnhancing(true);
        try {
            const res = await fetch('/api/enhance-prompt', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prompt }),
            });
            const data = await res.json();
            if (data.enhanced) {
                setPrompt(data.enhanced);
                toast.success("Prompt enhanced with AI magic! ✨");
            }
        } catch (e) {
            toast.error("Failed to enhance prompt. Try again.");
        } finally {
            setIsEnhancing(false);
        }
    };

    return (
        <section className="py-12 max-w-4xl mx-auto px-4">
            <motion.div
                variants={fadeInUp}
                initial="hidden"
                animate="visible"
                className="glass-panel p-6 sm:p-8 rounded-3xl space-y-6 border-primary/20 bg-gradient-to-br from-white/90 to-blue-50/90 dark:from-slate-900/90 dark:to-slate-900/50"
            >
                <div className="flex items-center justify-between">
                    <div className="space-y-1">
                        <h3 className="text-2xl font-bold flex items-center gap-2">
                            <Sparkles className="w-5 h-5 text-primary animate-pulse" />
                            Style Your Video
                        </h3>
                        <p className="text-muted-foreground text-sm">
                            Describe how you want the AI to edit your footage.
                        </p>
                    </div>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleEnhance}
                        disabled={isEnhancing}
                        className="hidden sm:flex rounded-full gap-2 border-primary/30 hover:bg-primary/5 text-primary"
                    >
                        <Wand2 className={`w-4 h-4 ${isEnhancing ? 'animate-spin' : ''}`} />
                        {isEnhancing ? 'Enhancing...' : 'Enhance with AI'}
                    </Button>
                </div>

                <div className="relative">
                    <textarea
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Example: Make it fast-paced like a MrBeast intro, add energetic subtitles, and emphasize the funny moments..."
                        className="w-full min-h-[150px] p-4 rounded-2xl bg-background/50 border border-border focus:border-primary/50 focus:ring-4 focus:ring-primary/10 transition-all resize-none text-lg placeholder:text-muted-foreground/50"
                    />
                    <div className="absolute bottom-4 right-4 sm:hidden">
                        <Button
                            size="icon"
                            variant="ghost"
                            onClick={handleEnhance}
                            disabled={isEnhancing}
                            className="rounded-full text-primary"
                        >
                            <Wand2 className={`w-5 h-5 ${isEnhancing ? 'animate-spin' : ''}`} />
                        </Button>
                    </div>
                </div>

                <div className="flex justify-end pt-2">
                    <Button
                        size="lg"
                        onClick={() => onPromptSubmit(prompt)}
                        disabled={isCreating || !prompt.trim()}
                        className="w-full sm:w-auto rounded-full px-8 h-12 text-lg shadow-xl shadow-primary/20 hover:scale-105 transition-transform"
                    >
                        {isCreating ? (
                            <>Creating Project...</>
                        ) : (
                            <>Generate Clips <ArrowRight className="ml-2 w-5 h-5" /></>
                        )}
                    </Button>
                </div>
            </motion.div>
        </section>
    );
}
