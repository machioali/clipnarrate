'use client';

import { motion } from 'framer-motion';
import { Wand2, Scissors, Film, Clock, Shield, Sparkles, Zap, Layers, Share2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { fadeIn, staggerContainer } from '@/lib/animations';

const features = [
    {
        title: 'AI Commentary',
        description: 'Transform silent footage into engaging stories with generated scripts.',
        icon: Wand2,
        className: 'md:col-span-2 md:row-span-2',
        gradient: 'from-blue-500/20 to-cyan-500/20'
    },
    {
        title: 'Smart Cutting',
        description: 'Auto-detects hooks & highlights.',
        icon: Scissors,
        className: 'md:col-span-1 md:row-span-1',
        gradient: 'from-purple-500/20 to-pink-500/20'
    },
    {
        title: 'Multi-Format',
        description: 'Export for TikTok, Reels & Shorts.',
        icon: Film,
        className: 'md:col-span-1 md:row-span-1',
        gradient: 'from-amber-500/20 to-orange-500/20'
    },
    {
        title: 'Lightning Fast',
        description: 'Render clips in seconds, not hours.',
        icon: Zap,
        className: 'md:col-span-1 md:row-span-2',
        gradient: 'from-emerald-500/20 to-green-500/20'
    }
];

export function FeaturesGrid() {
    return (
        <section className="py-24 relative z-10">
            <div className="container px-4 md:px-6">
                <motion.div
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, margin: "-100px" }}
                    variants={staggerContainer}
                    className="space-y-12"
                >
                    <div className="text-center max-w-2xl mx-auto space-y-4">
                        <motion.h2 variants={fadeIn} className="text-3xl md:text-5xl font-bold tracking-tight">
                            Power Under the Hood
                        </motion.h2>
                        <motion.p variants={fadeIn} className="text-muted-foreground text-lg">
                            Packed with advanced AI features to automate your entire creative workflow.
                        </motion.p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 md:grid-rows-2 gap-4 h-full md:h-[600px]">
                        {features.map((feature, i) => (
                            <motion.div
                                key={i}
                                variants={fadeIn}
                                whileHover={{ scale: 1.02 }}
                                className={cn(
                                    "relative group overflow-hidden rounded-3xl border border-border/50 bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm p-8 flex flex-col justify-between transition-all duration-300 hover:shadow-2xl hover:border-primary/50",
                                    feature.className
                                )}
                            >
                                <div className={cn("absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 bg-gradient-to-br", feature.gradient)} />

                                <div className="relative z-10">
                                    <div className="p-3 w-fit rounded-2xl bg-background/50 backdrop-blur-md mb-4 group-hover:scale-110 transition-transform duration-300">
                                        <feature.icon className="w-8 h-8 text-primary" />
                                    </div>
                                    <h3 className="text-2xl font-bold mb-2">{feature.title}</h3>
                                    <p className="text-muted-foreground">{feature.description}</p>
                                </div>

                                {/* Decorative Elements for larger cards */}
                                {i === 0 && (
                                    <div className="absolute right-0 bottom-0 opacity-10 transform translate-x-10 translate-y-10">
                                        <Wand2 className="w-64 h-64 text-primary" />
                                    </div>
                                )}
                            </motion.div>
                        ))}
                    </div>
                </motion.div>
            </div>
        </section>
    );
}
