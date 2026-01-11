'use client';

import Link from 'next/link';

export function Footer() {
    return (
        <footer className="border-t border-border bg-background/50 backdrop-blur-sm">
            <div className="container flex flex-col gap-6 py-8 md:flex-row md:items-center md:justify-between md:py-12 px-4 md:px-6">
                <div className="flex flex-col gap-2">
                    <p className="text-lg font-bold tracking-tight">ClipNarrate</p>
                    <p className="text-xs text-muted-foreground max-w-xs">
                        The AI-powered video editor for the next generation of creators.
                        Rendered with love and GPUs.
                    </p>
                </div>
                <div className="flex gap-4 text-sm text-muted-foreground">
                    <Link href="#" className="hover:text-primary transition-colors">Privacy</Link>
                    <Link href="#" className="hover:text-primary transition-colors">Terms</Link>
                    <Link href="#" className="hover:text-primary transition-colors">Twitter</Link>
                    <Link href="#" className="hover:text-primary transition-colors">Discord</Link>
                </div>
                <div className="text-xs text-muted-foreground">
                    © {new Date().getFullYear()} ClipNarrate Inc.
                </div>
            </div>
        </footer>
    );
}
