'use client';

import { motion } from 'framer-motion';
import { Sparkles, ArrowRight, PlayCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { fadeIn, fadeInUp, staggerContainer } from '@/lib/animations';

export function HeroSection() {
    return (
        <section className="relative overflow-hidden pt-32 pb-20 sm:pt-40 sm:pb-24 min-h-[80vh] flex items-center justify-center">
            {/* Background Glow Effects */}
            <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[600px] bg-primary/20 rounded-full blur-[120px] opacity-50 animate-pulse-glow" />
                <div className="absolute bottom-0 right-0 w-[800px] h-[600px] bg-secondary/30 rounded-full blur-[100px] opacity-30" />
            </div>

            <div className="container px-4 md:px-6 relative z-10">
                <motion.div
                    variants={staggerContainer}
                    initial="hidden"
                    animate="visible"
                    className="text-center max-w-4xl mx-auto space-y-8"
                >
                    {/* Badge */}
                    <motion.div variants={fadeInUp} className="flex justify-center">
                        <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 border border-white/20 backdrop-blur-md text-sm font-medium text-primary shadow-lg hover:bg-white/20 transition-colors cursor-pointer">
                            <Sparkles className="w-4 h-4 fill-current" />
                            <span>AI-Powered Video Alchemy</span>
                        </span>
                    </motion.div>

                    {/* Headline */}
                    <motion.h1
                        variants={fadeInUp}
                        className="text-5xl md:text-7xl font-bold tracking-tight leading-[1.1]"
                    >
                        Turn Boring Videos into <br className="hidden md:block" />
                        <span className="gradient-text-primary text-glow inline-block mt-2">Viral Masterpieces</span>
                    </motion.h1>

                    {/* Subheadline */}
                    <motion.p
                        variants={fadeInUp}
                        className="text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed"
                    >
                        Upload raw footage or paste a URL. Our AI instantly detects hooks, generates commentary, and edits specifically for TikTok, Reels, and Shorts.
                    </motion.p>

                    {/* CTA Buttons */}
                    <motion.div
                        variants={fadeInUp}
                        className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4"
                    >
                        <Button size="lg" className="h-14 px-8 text-lg rounded-full shadow-xl shadow-primary/20 hover:shadow-primary/40 hover:-translate-y-1 transition-all duration-300 w-full sm:w-auto">
                            Start Creating Now <ArrowRight className="ml-2 w-5 h-5" />
                        </Button>
                        <Button variant="outline" size="lg" className="h-14 px-8 text-lg rounded-full border-primary/20 hover:bg-primary/5 w-full sm:w-auto backdrop-blur-sm">
                            <PlayCircle className="mr-2 w-5 h-5" /> Watch Demo
                        </Button>
                    </motion.div>
                </motion.div>
            </div>
        </section>
    );
}
