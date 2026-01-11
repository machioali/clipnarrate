'use client';

import { motion } from 'framer-motion';
import { Star } from 'lucide-react';

const testimonials = [
    {
        content: "The AI commentary is scarily accurate. It doubled my retention rate overnight.",
        author: "Alex Hormozi(ish)",
        role: "Growth Expert"
    },
    {
        content: "I haven't opened Premiere Pro in 3 weeks. ClipNarrate does it all.",
        author: "Sarah Jenkins",
        role: "Lifestyle Vlogger"
    },
    {
        content: "Best tool for repurposing podcast clips. The hook detection is gold.",
        author: "The Tech Daily",
        role: "Podcast Network"
    },
    {
        content: "Finally, an AI editor that understands pacing and humor.",
        author: "Mike Chen",
        role: "Food Reviewer"
    },
    {
        content: "Saves me 10 hours a week. Worth every penny.",
        author: "Jessica Li",
        role: "Edu-Creator"
    }
];

export function TestimonialsSection() {
    return (
        <section className="py-24 overflow-hidden bg-muted/30">
            <div className="container px-4 md:px-6 mb-12 text-center">
                <h2 className="text-3xl font-bold tracking-tight mb-4">Loved by Creators</h2>
                <div className="flex justify-center gap-1">
                    {[...Array(5)].map((_, i) => (
                        <Star key={i} className="w-5 h-5 fill-yellow-400 text-yellow-400" />
                    ))}
                </div>
            </div>

            <div className="relative w-full">
                <div className="absolute inset-y-0 left-0 w-32 bg-gradient-to-r from-background to-transparent z-10" />
                <div className="absolute inset-y-0 right-0 w-32 bg-gradient-to-l from-background to-transparent z-10" />

                <motion.div
                    className="flex gap-6 w-max"
                    animate={{ x: ["0%", "-50%"] }}
                    transition={{
                        repeat: Infinity,
                        ease: "linear",
                        duration: 30
                    }}
                >
                    {[...testimonials, ...testimonials].map((t, i) => (
                        <div
                            key={i}
                            className="w-[350px] md:w-[450px] p-8 rounded-3xl bg-background border border-border shadow-sm flex flex-col justify-between"
                        >
                            <p className="text-lg leading-relaxed font-medium mb-6">"{t.content}"</p>
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold">
                                    {t.author[0]}
                                </div>
                                <div>
                                    <p className="font-semibold text-sm">{t.author}</p>
                                    <p className="text-xs text-muted-foreground">{t.role}</p>
                                </div>
                            </div>
                        </div>
                    ))}
                </motion.div>
            </div>
        </section>
    );
}
