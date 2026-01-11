'use client'

/* eslint-disable @next/next/no-img-element */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  BadgeInfo,
  Brush,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Palette,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Wand2,
  Upload,
  ArrowUp,
  History,
  Home,
  Star,
  User,
  Palette as Color,
  Music,
  Mic,
  Users,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

type StyleTemplate = {
  id: string
  title: string
  subtitle: string
  ratio: string
  styleId: string
  prompt: string
  accent: string
  source?: string
  previewUrl?: string
}

const STYLE_PRESETS = [
  {
    id: 'anime',
    label: 'Anime',
    description: 'Cinematic cel-shaded storytelling with expressive characters.',
    gradient: 'linear-gradient(135deg, #ff6fb3 0%, #ffd3f0 100%)',
  },
  {
    id: 'chibi',
    label: 'Chibi',
    description: 'Super-deformed charm with glossy highlights and kawaii palettes.',
    gradient: 'linear-gradient(135deg, #ffa6ff 0%, #ffe9ff 100%)',
  },
  {
    id: 'ghibli',
    label: 'Ghibli',
    description: 'Painterly nostalgia, warm tones, and heartfelt storytelling.',
    gradient: 'linear-gradient(135deg, #f7b267 0%, #fbd786 100%)',
  },
  {
    id: 'real',
    label: 'Real',
    description: 'Grounded realism with soft lighting and cinematic depth.',
    gradient: 'linear-gradient(135deg, #6b7cff 0%, #c2ccff 100%)',
  },
  {
    id: 'watermark',
    label: 'Watermark',
    description: 'Artistic watermark effects with translucent overlays.',
    gradient: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
  },
  {
    id: 'cyberpunk',
    label: 'Cyberpunk',
    description: 'Neon-drenched dystopia with digital glitch and chrome.',
    gradient: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
  },
  {
    id: 'pixel',
    label: 'Pixel',
    description: 'Retro 8-bit aesthetics with blocky charm and nostalgic palettes.',
    gradient: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
  },
]

type RemoteTemplateSeed = Omit<StyleTemplate, 'prompt' | 'source'> & { query: string }

const REMOTE_TEMPLATE_SOURCES: RemoteTemplateSeed[] = [
  {
    id: 'lexica-neon-noir',
    title: 'Neon Noir Streets',
    subtitle: 'Cinematic rain reflections & neon haze',
    ratio: '16:9',
    styleId: 'cinematic',
    accent: 'from-[#3946ff] via-[#6b7aff] to-[#a8b3ff]',
    query: 'neon noir cinematic rain city street photography',
  },
  {
    id: 'lexica-storybook-whimsy',
    title: 'Storybook Glow',
    subtitle: 'Soft illustrated whimsy & cozy palettes',
    ratio: '3:4',
    styleId: 'illustrated',
    accent: 'from-[#ff905f] via-[#ffbe7d] to-[#ffe8c0]',
    query: 'storybook illustration magical fox warm lighting',
  },
  {
    id: 'lexica-botanical-editorial',
    title: 'Botanical Editorial',
    subtitle: 'Macro flora with luxury portrait styling',
    ratio: '1:1',
    styleId: 'photoreal',
    accent: 'from-[#34b5a8] via-[#79d6c9] to-[#d3f3ed]',
    query: 'botanical portrait macro photography surreal flowers',
  },
  {
    id: 'lexica-hovering-city',
    title: 'Hovering Cityscape',
    subtitle: 'Epic floating architecture in golden hour',
    ratio: '9:16',
    styleId: 'cinematic',
    accent: 'from-[#7468ff] via-[#a29cff] to-[#d8d5ff]',
    query: 'floating city concept art sunrise volumetric light',
  },
  {
    id: 'lexica-anime-cyberwave',
    title: 'Anime Cyberwave',
    subtitle: 'Cel-shaded neon character energy',
    ratio: '9:16',
    styleId: 'illustrated',
    accent: 'from-[#ff6fb3] via-[#ff92ce] to-[#ffd3f0]',
    query: 'anime character cyberpunk neon portrait full body',
  },
  {
    id: 'lexica-luxe-product',
    title: 'Luxe Product Frame',
    subtitle: 'Minimal product hero on marble',
    ratio: '4:5',
    styleId: 'photoreal',
    accent: 'from-[#4d7bff] via-[#80a2ff] to-[#c5d2ff]',
    query: 'luxury product photography watch on marble soft light',
  },
]

const ASPECT_RATIOS = [
  {
    id: '1:1',
    label: 'Square',
    width: 1024,
    height: 1024,
    usage: 'Instagram, LinkedIn, Facebook',
    orientation: 'square',
  },
  {
    id: '3:4',
    label: 'Portrait',
    width: 896,
    height: 1152,
    usage: 'Posters, Editorial, Pinterest',
    orientation: 'portrait',
  },
  {
    id: '16:9',
    label: 'Landscape',
    width: 1152,
    height: 648,
    usage: 'YouTube, Presentations, Web Hero',
    orientation: 'landscape',
  },
  {
    id: '9:16',
    label: 'Mobile',
    width: 768,
    height: 1344,
    usage: 'TikTok, Shorts, Stories',
    orientation: 'portrait',
  },
]

const ASPECT_LOOKUP = ASPECT_RATIOS.reduce<Record<string, (typeof ASPECT_RATIOS)[number]>>((acc, ratio) => {
  acc[ratio.id] = ratio
  return acc
}, {} as Record<string, (typeof ASPECT_RATIOS)[number]>)

const GUIDANCE_PRESETS = [5, 7, 10, 12, 15]
const STEP_PRESETS = [20, 30, 40, 50]

const SAMPLE_PROMPTS = [
  'Ultra wide shot of a neon-lit rainstorm over Tokyo streets, cinematic lighting, reflections on wet asphalt, cyberpunk aesthetic, photorealistic, 8k',
  'Children\'s book illustration of a curious fox discovering a hidden library, warm lighting, magical atmosphere, detailed textures, watercolor style',
  'Hyper-realistic portrait of an astronaut made of blooming flowers, studio lighting, cosmic background, intricate details, award-winning photography',
  'Concept art of a floating city built atop ancient trees at golden hour, fantasy architecture, ethereal lighting, matte painting style, epic scale',
  'Minimalist product photography of a luxury watch on marble surface, soft shadows, commercial lighting, brand aesthetic, high-end commercial',
  'Anime character design in cyberpunk setting, neon hair, futuristic fashion, dynamic pose, cel shading, detailed background',
  'Architectural visualization of a sustainable underwater research facility, bubble domes, marine life integration, blue hour lighting, professional render',
  'Food photography of gourmet dessert, macro details, shallow depth of field, natural lighting, Michelin star presentation',
]

const STYLE_TEMPLATES: StyleTemplate[] = [
  {
    id: 'anime-bloom',
    title: 'Anime Bloom',
    subtitle: 'Cel-shaded storytelling with cinematic glow',
    ratio: '16:9',
    styleId: 'anime',
    prompt: 'hyper detailed anime illustration of a determined heroine in a neon city, cinematic lighting, dynamic composition, ultra crisp line work, volumetric atmosphere',
    accent: 'from-[#ff6fb3] via-[#ff92ce] to-[#ffd3f0]',
    previewUrl: '/styles/anime.webp',
    source: 'Lexica.art',
  },
  {
    id: 'chibi-gleam',
    title: 'Chibi Gleam',
    subtitle: 'Super-deformed charm with candy colors',
    ratio: '4:5',
    styleId: 'chibi',
    prompt: 'chibi style character illustration, oversized eyes sparkling, pastel palette, soft shading, kawaii accessories, bustling street background, studio quality',
    accent: 'from-[#ffa6ff] via-[#ffc4ff] to-[#ffe9ff]',
    previewUrl: '/styles/chibi.png',
    source: 'Lexica.art',
  },
  {
    id: 'ghibli-sunrise',
    title: 'Ghibli Sunrise',
    subtitle: 'Painterly nostalgia with warm storybook tones',
    ratio: '3:2',
    styleId: 'ghibli',
    prompt: 'studio ghibli inspired animation still, gentle sunrise, whimsical city street, soft painterly textures, heartfelt expression, cinematic depth of field',
    accent: 'from-[#f7b267] via-[#f79d65] to-[#fbd786]',
    previewUrl: '/styles/ghibli.png',
    source: 'Lexica.art',
  },
  {
    id: 'real-lumina',
    title: 'Real Lumina',
    subtitle: 'Photography-grade realism with golden hour warmth',
    ratio: '3:2',
    styleId: 'real',
    prompt: 'ultra realistic portrait photography of a young woman at sunset, cinematic bokeh, glowing rim light, 50mm lens, soft color grading, natural expression',
    accent: 'from-[#6b7cff] via-[#9ea7ff] to-[#d5daff]',
    previewUrl: '/styles/real.png',
    source: 'Lexica.art',
  },
  {
    id: 'watermark-flow',
    title: 'Watermark Flow',
    subtitle: 'Artistic translucent overlays with elegant patterns',
    ratio: '16:9',
    styleId: 'watermark',
    prompt: 'artistic watermark style, translucent overlays, elegant flowing patterns, subtle text integration, watercolor effects, soft transparency layers',
    accent: 'from-[#4facfe] via-[#00c9fe] to-[#00f2fe]',
    previewUrl: '/styles/watermark.png',
    source: 'Custom',
  },
  {
    id: 'cyberpunk-neon',
    title: 'Cyberpunk Neon',
    subtitle: 'Neon-drenched dystopia with digital glitch',
    ratio: '16:9',
    styleId: 'cyberpunk',
    prompt: 'cyberpunk aesthetic, neon lights, digital glitch effects, chrome surfaces, dystopian cityscape, holographic displays, futuristic technology',
    accent: 'from-[#f093fb] via-[#f5576c] to-[#ff6b6b]',
    previewUrl: '/styles/cyberpunk.png',
    source: 'Custom',
  },
  {
    id: 'pixel-retro',
    title: 'Pixel Retro',
    subtitle: 'Retro 8-bit aesthetics with blocky charm',
    ratio: '4:3',
    styleId: 'pixel',
    prompt: 'pixel art style, 8-bit retro aesthetics, blocky characters, nostalgic color palette, video game art, pixelated textures, retro gaming',
    accent: 'from-[#fa709a] via-[#fee140] to-[#ffd700]',
    previewUrl: '/styles/pixel.png',
    source: 'Custom',
  },
]

const NEGATIVE_PROMPT_LIBRARY = [
  'blurry', 'low quality', 'distorted', 'duplicate limbs', 'watermark', 'text', 'signature', 'jpeg artifacts', 'noisy',
  'ugly', 'deformed', 'bad anatomy', 'extra fingers', 'missing limbs', 'fused fingers', 'too many fingers',
  'poorly drawn hands', 'poorly drawn face', 'mutation', 'mutated', 'extra limb', 'poor proportions',
  'bad lighting', 'flat colors', 'oversaturated', 'undersaturated', 'bad composition', 'cropped', 'out of frame',
]


type ModelCapability =
  | 'text-to-image'
  | 'image-to-image'
  | 'inpainting'
  | 'outpainting'
  | 'controlnet'
  | 'upscaling'

type ModelDefinition = {
  id: string
  label: string
  description: string
  guidance: number
  steps: number
  maxResolution: string
  strengths: string[]
  cost: string
  status?: 'recommended' | 'beta' | 'experimental'
}

type ModelProviderMeta = {
  id: string
  name: string
  tagline: string
  vendor: string
  gradient: string
  logo?: string
  icon?: React.ComponentType<any>
  capabilities: ModelCapability[]
  models: ModelDefinition[]
  notes?: string
}

const MODEL_PROVIDERS: ModelProviderMeta[] = [
  {
    id: 'black-forest-labs',
    name: 'Black Forest Labs',
    vendor: 'FLUX.1',
    tagline: 'Legacy Flux presets currently routed through Stability SDXL engines for compatibility.',
    gradient: 'linear-gradient(135deg, #5a6bff 0%, #9ea7ff 100%)',
    logo: '/logos/flux.png',
    capabilities: ['text-to-image', 'image-to-image', 'inpainting', 'outpainting'],
    models: [
      {
        id: 'flux-dev',
        label: 'FLUX.1 [dev] (Stability fallback)',
        description: 'Routes to Stability SDXL engines so existing presets continue to work.',
        guidance: 7,
        steps: 28,
        maxResolution: '2048 × 2048',
        strengths: ['Hero imagery', 'Look development', 'Advanced prompting'],
        cost: 'Free',
        status: 'recommended',
      },
      {
        id: 'flux-schnell',
        label: 'FLUX.1 [schnell] (Stability fallback)',
        description: 'Uses Stability SDXL fast engines; tuned for quick drafts.',
        guidance: 6,
        steps: 6,
        maxResolution: '1536 × 1536',
        strengths: ['Real-time previews', 'Interactive sessions', 'Concept sketches'],
        cost: 'Free',
        status: 'beta',
      },
      {
        id: 'flux-tools',
        label: 'FLUX.1 Tools (Stability fallback)',
        description: 'Stability SDXL route until Flux editing support lands.',
        guidance: 7,
        steps: 32,
        maxResolution: '2048 × 2048',
        strengths: ['Inpainting', 'Variant blends', 'Compositional tweaks'],
        cost: 'Free',
        status: 'experimental',
      },
      {
        id: 'flux2-dev',
        label: 'FLUX.2 (Stability fallback)',
        description: 'Temporarily mapped to Stability SDXL engines to ensure generation works.',
        guidance: 7,
        steps: 30,
        maxResolution: '1024 × 1024',
        strengths: ['General-purpose renders', 'Concept art', 'Visual exploration'],
        cost: 'Free',
        status: 'beta',
      },
    ],
    notes: 'Original Flux endpoints require paid providers; these presets currently point to Stability SDXL engines.',
  },
  {
    id: 'bytez',
    name: 'Bytez',
    vendor: 'Bytez Model API',
    tagline: 'Text-to-image via Bytez model endpoints (API key required).',
    gradient: 'linear-gradient(135deg, #111827 0%, #4338ca 55%, #7c3aed 100%)',
    capabilities: ['text-to-image'],
    models: [
      {
        id: 'fal/FLUX.2-dev-Turbo',
        label: 'FLUX.2 Dev Turbo (Bytez)',
        description: 'Fast FLUX.2 turbo endpoint via Bytez.',
        guidance: 7,
        steps: 8,
        maxResolution: '1024 × 1024',
        strengths: ['Fast drafts', 'Concept exploration', 'Crisp detail'],
        cost: 'Paid',
        status: 'beta',
      },
      {
        id: 'stabilityai/stable-diffusion-xl-base-1.0',
        label: 'SDXL Base 1.0 (Bytez)',
        description: 'Stability SDXL Base 1.0 via Bytez.',
        guidance: 9,
        steps: 30,
        maxResolution: '1024 × 1024',
        strengths: ['General-purpose', 'Photoreal', 'High detail'],
        cost: 'Paid',
        status: 'beta',
      },
    ],
    notes: 'Requires BYTEZ_API_KEY. Text-to-image only.',
  },
  {
    id: 'pollinations',
    name: 'Pollinations',
    vendor: 'pollinations.ai',
    tagline: 'Keyless prompt-to-image via pollinations.ai/p/{prompt} (ideal for UI testing).',
    gradient: 'linear-gradient(135deg, #34d399 0%, #60a5fa 100%)',
    capabilities: ['text-to-image'],
    models: [
      {
        id: 'pollinations-keyless',
        label: 'Pollinations (Keyless)',
        description: 'Returns an image URL directly from your prompt (no API key).',
        guidance: 7,
        steps: 30,
        maxResolution: 'Varies',
        strengths: ['Instant previews', 'UI testing', 'No backend required'],
        cost: 'Free',
        status: 'beta',
      },
    ],
    notes: 'Uses https://pollinations.ai/p/{prompt}. Advanced gen.pollinations.ai key flow is not used.',
  },
  {
    id: 'stability',
    name: 'Stability AI',
    vendor: 'Stable Diffusion XL',
    tagline: 'Flagship open diffusion suite for photoreal, fast drafts, and ControlNet flows.',
    gradient: 'linear-gradient(135deg, #ff8a7a 0%, #ffd3a3 100%)',
    logo: '/logos/stability.png',
    capabilities: ['text-to-image', 'image-to-image', 'inpainting', 'controlnet', 'upscaling'],
    models: [
      {
        id: 'sdxl-base-1-0',
        label: 'SDXL Base 1.0',
        description: 'Latest official SDXL foundation for high-detail 1024+ renders.',
        guidance: 9,
        steps: 40,
        maxResolution: '2048 × 2048',
        strengths: ['Product renders', 'Lifestyle shoots', 'Archviz'],
        cost: 'Free',
        status: 'recommended',
      },
      {
        id: 'sdxl-refiner-1-0',
        label: 'SDXL Refiner 1.0',
        description: 'Optional second-pass refiner for SDXL Base to sharpen textures.',
        guidance: 7,
        steps: 20,
        maxResolution: '2048 × 2048',
        strengths: ['Texture enhancement', 'Macro shots', 'Print-ready detail'],
        cost: 'Free',
        status: 'beta',
      },
      {
        id: 'sdxl-turbo',
        label: 'SDXL Turbo',
        description: 'Few-step SDXL for real-time concept previews and interactive workshops.',
        guidance: 5,
        steps: 8,
        maxResolution: '1024 × 1024',
        strengths: ['Storyboard beats', 'Live ideation', 'Rapid drafts'],
        cost: 'Free',
      },
      {
        id: 'sd15-turbo',
        label: 'SD Turbo 1.5',
        description: 'Distilled SD 1.5 pipeline for ultra-fast 2–4 step generations.',
        guidance: 5,
        steps: 4,
        maxResolution: '768 × 768',
        strengths: ['Thumbnailing', 'Interactive sketching', 'Low-latency bots'],
        cost: 'Free',
      },
      {
        id: 'sdxl-lightning-4',
        label: 'SDXL Lightning 4-Step',
        description: 'Lightning acceleration branch targeting 4-step high-res output.',
        guidance: 5,
        steps: 4,
        maxResolution: '1024 × 1024',
        strengths: ['Realtime mockups', 'UI previews', 'Motion frames'],
        cost: 'Free',
        status: 'experimental',
      },
      {
        id: 'sdxl-lightning-8',
        label: 'SDXL Lightning 8-Step',
        description: 'Balanced Lightning mode for fidelity while staying latency-friendly.',
        guidance: 6,
        steps: 8,
        maxResolution: '1536 × 1536',
        strengths: ['Production drafts', 'Marketing visuals', 'Moodboards'],
        cost: 'Free',
      },
    ],
    notes: 'Pair these releases with ControlNet SDXL or LoRA packs for domain-specific control.',
  },
  {
    id: 'segmind',
    name: 'Segmind',
    vendor: 'SSD Series',
    tagline: 'Lean SDXL distillations optimised for edge deployment and fast inference.',
    gradient: 'linear-gradient(135deg, #00d2ff 0%, #3a7bd5 100%)',
    logo: '/logos/segmind.png',
    capabilities: ['text-to-image', 'image-to-image', 'inpainting'],
    models: [
      {
        id: 'ssd-1b',
        label: 'SSD-1B',
        description: '50% smaller SDXL distill that keeps fidelity while cutting latency by 60%.',
        guidance: 7,
        steps: 25,
        maxResolution: '1024 × 1024',
        strengths: ['Edge deployment', 'Batch generation', 'ComfyUI pipelines'],
        cost: 'Free',
        status: 'recommended',
      },
      {
        id: 'ssd-1b-lite',
        label: 'SSD-1B Lite',
        description: 'Quantised Lite variant tuned for smaller GPUs and serverless inference.',
        guidance: 6,
        steps: 20,
        maxResolution: '768 × 768',
        strengths: ['Serverless jobs', 'Cost-sensitive runs', 'Mobile labs'],
        cost: 'Free',
        status: 'beta',
      },
    ],
    notes: 'Great fit when you need SDXL quality on modest hardware or cloud-free setups.',
  },
  {
    id: 'playground',
    name: 'Playground',
    vendor: 'Playground v2.5',
    tagline: 'Aesthetic-focused diffusion releases with strong color grading and faces.',
    gradient: 'linear-gradient(135deg, #7f5bff 0%, #ff93e1 100%)',
    logo: '/logos/playground.png',
    capabilities: ['text-to-image', 'image-to-image', 'upscaling'],
    models: [
      {
        id: 'playground-v2-5',
        label: 'Playground v2.5',
        description: '1024² diffusion model tuned for punchy colors and human preference wins.',
        guidance: 7,
        steps: 30,
        maxResolution: '1024 × 1024',
        strengths: ['Portraits', 'Fashion lookbooks', 'Editorial spreads'],
        cost: 'Free',
        status: 'recommended',
      },
      {
        id: 'playground-v2-5-aesthetic',
        label: 'Playground v2.5 Aesthetic',
        description: 'LoRA-enhanced checkpoint with extra polish for campaigns and social.',
        guidance: 7,
        steps: 28,
        maxResolution: '1024 × 1024',
        strengths: ['Brand campaigns', 'Lifestyle shoots', 'Influencer content'],
        cost: 'Free',
        status: 'beta',
      },
    ],
    notes: 'Released February 2024; excels at expressive lighting and trending palettes.',
  },
  {
    id: 'community-photoreal',
    name: 'Community Photoreal',
    vendor: 'Civitai Hub',
    tagline: 'Trusted SD fine-tunes for portraits, product shots, and cinematic realism.',
    gradient: 'linear-gradient(135deg, #4ecdc4 0%, #556270 100%)',
    icon: ImageIcon,
    capabilities: ['text-to-image', 'image-to-image', 'inpainting'],
    models: [
      {
        id: 'dreamshaper-8',
        label: 'DreamShaper 8',
        description: 'Versatile SD 1.5 mixture balancing illustration and photoreal output.',
        guidance: 8,
        steps: 28,
        maxResolution: '1024 × 1024',
        strengths: ['Key art', 'Product hero shots', 'General purpose'],
        cost: 'Free',
        status: 'recommended',
      },
      {
        id: 'realistic-vision-5',
        label: 'Realistic Vision 5',
        description: 'Photographic SD 1.5 tune known for high-quality faces and skin tones.',
        guidance: 7,
        steps: 30,
        maxResolution: '1024 × 1024',
        strengths: ['Portraits', 'Beauty', 'Lifestyle'],
        cost: 'Free',
      },
      {
        id: 'juggernaut-xl',
        label: 'Juggernaut XL',
        description: 'Cinematic SDXL blend with dramatic lighting and depth cues.',
        guidance: 8,
        steps: 32,
        maxResolution: '1536 × 1536',
        strengths: ['Cinematic frames', 'Concept art', 'Poster design'],
        cost: 'Free',
      },
      {
        id: 'protogen-x58',
        label: 'Protogen x5.8',
        description: 'Sci-fi oriented SD 1.5 checkpoint with sharp detail and contrast.',
        guidance: 8,
        steps: 28,
        maxResolution: '1024 × 1024',
        strengths: ['Sci-fi', 'Futuristic UI', 'Hard surface'],
        cost: 'Free',
      },
      {
        id: 'cyberrealistic-v4',
        label: 'CyberRealistic v4',
        description: 'Photo-centric mix delivering crisp edges and vibrant neon palettes.',
        guidance: 7,
        steps: 24,
        maxResolution: '1024 × 1024',
        strengths: ['Cyberpunk portraiture', 'Night scenes', 'Tech fashion'],
        cost: 'Free',
      },
      {
        id: 'analog-diffusion-v4',
        label: 'Analog Diffusion v4',
        description: 'Film-inspired checkpoint with grain, lens aberrations, and nostalgia.',
        guidance: 8,
        steps: 32,
        maxResolution: '1024 × 1024',
        strengths: ['Vintage shoots', 'Editorial', 'Mood pieces'],
        cost: 'Free',
      },
    ],
    notes: 'All models are community maintained—verify licensing before commercial deployment.',
  },
  {
    id: 'community-stylized',
    name: 'Community Stylized',
    vendor: 'Civitai Hub',
    tagline: 'Stylization-heavy fine-tunes for anime, illustration, and graphic worlds.',
    gradient: 'linear-gradient(135deg, #ff9a9e 0%, #fad0c4 100%)',
    icon: LayoutGrid,
    capabilities: ['text-to-image', 'image-to-image'],
    models: [
      {
        id: 'rev-animated-1-2',
        label: 'Rev Animated v1.2',
        description: 'Hybrid anime/real mix delivering vibrant characters with painterly light.',
        guidance: 7,
        steps: 26,
        maxResolution: '960 × 960',
        strengths: ['Anime key art', 'Stylized portraits', 'Storyboards'],
        cost: 'Free',
        status: 'recommended',
      },
      {
        id: 'anything-v5',
        label: 'Anything V5',
        description: 'Classic anime SD 1.5 tune with strong line art and cel shading.',
        guidance: 7,
        steps: 24,
        maxResolution: '768 × 768',
        strengths: ['Manga panels', 'Character sheets', 'Light novels'],
        cost: 'Free',
      },
      {
        id: 'pastel-mix',
        label: 'Pastel Mix',
        description: 'Soft pastel palette mix ideal for dreamy fashion and kawaii worlds.',
        guidance: 7,
        steps: 24,
        maxResolution: '768 × 768',
        strengths: ['Pastel scenes', 'Product packaging', 'Illustrated ads'],
        cost: 'Free',
      },
      {
        id: 'openjourney-v4',
        label: 'OpenJourney v4',
        description: 'Midjourney-inspired SD 1.5 tune for painterly gradients and bold shapes.',
        guidance: 8,
        steps: 28,
        maxResolution: '960 × 960',
        strengths: ['Poster art', 'Concept spreads', 'Album covers'],
        cost: 'Free',
      },
      {
        id: 'pixart-alpha',
        label: 'PixArt-α',
        description: 'Transformer-based open release specialising in anime and stylized renders.',
        guidance: 7,
        steps: 32,
        maxResolution: '1024 × 1024',
        strengths: ['Anime cinematics', '2D animation frames', 'Stylized promo'],
        cost: 'Free',
      },
    ],
    notes: 'Great for stylized storytelling—pair with LoRA packs for niche aesthetics.',
  },
  {
    id: 'multilingual-research',
    name: 'Multilingual & Research',
    vendor: 'Open Weights',
    tagline: 'Niche releases covering multilingual prompts, cascades, and diffusion research.',
    gradient: 'linear-gradient(135deg, #43cea2 0%, #185a9d 100%)',
    icon: RefreshCw,
    capabilities: ['text-to-image', 'inpainting', 'outpainting'],
    models: [
      {
        id: 'kandinsky-3',
        label: 'Kandinsky 3',
        description: 'Bilingual diffusion with strong graphic composition and typography support.',
        guidance: 7,
        steps: 30,
        maxResolution: '1024 × 1024',
        strengths: ['Multilingual assets', 'Graphic design', 'Poster work'],
        cost: 'Free',
        status: 'recommended',
      },
      {
        id: 'unidiffusion-xl',
        label: 'UniDiffusion XL',
        description: 'Multilingual SDXL variant aligned for consistent prompt transfer.',
        guidance: 7,
        steps: 32,
        maxResolution: '1536 × 1536',
        strengths: ['Cross-language prompts', 'Localization', 'Mixed scripts'],
        cost: 'Free',
      },
      {
        id: 'deepfloyd-if',
        label: 'DeepFloyd IF',
        description: 'Three-stage cascade known for text fidelity and sharp logo generation.',
        guidance: 8,
        steps: 48,
        maxResolution: '1024 × 1024',
        strengths: ['Typography', 'Logos', 'Precise text renders'],
        cost: 'Free',
        status: 'experimental',
      },
    ],
    notes: 'Expect heavier pipelines—ideal for research setups and localisation workflows.',
  },
]

const MODEL_OPTIONS = MODEL_PROVIDERS.flatMap((provider) =>
  provider.models.map((model) => ({ provider, model }))
)

const MODEL_FILTERS: { id: 'all' | string; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'realistic', label: 'Realistic' },
  { id: 'upscaling', label: 'Upscaling' },
  { id: 'editing', label: 'Editing' },
  { id: 'fast', label: 'Fast' },
]

const MODEL_FILTER_KEYWORDS: Record<string, string[]> = {
  realistic: ['realistic', 'photograph', 'photoreal', 'photo-centric', 'portrait', 'photography'],
  upscaling: ['upscale', 'upscaling', 'super-res', 'super resolution', 'refiner', 'high-res'],
  editing: ['edit', 'editing', 'inpaint', 'outpaint', 'retouch', 'variant', 'control', 'tooling'],
  fast: ['fast', 'rapid', 'lightning', 'turbo', 'real-time', 'real time', 'realtime', 'low-latency', 'schnell', 'quick'],
}

function formatModelBadge(status?: ModelDefinition['status']) {
  switch (status) {
    case 'recommended':
      return 'Pro'
    case 'beta':
      return 'Beta'
    case 'experimental':
      return 'Lab'
    default:
      return null
  }
}

type NavTabKey = 'home' | 'history' | 'public'

const NAV_TABS: { id: NavTabKey; label: string; icon: React.ComponentType<any> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'history', label: 'History', icon: History },
  { id: 'public', label: 'Public', icon: Users },
]

const CAPABILITY_COLORS: Record<ModelCapability, string> = {
  'text-to-image': 'bg-[#ecf0ff] text-[#2f3fa0]',
  'image-to-image': 'bg-[#fff5ec] text-[#a35a1b]',
  inpainting: 'bg-[#f2f6ff] text-[#2a3c9a]',
  outpainting: 'bg-[#fef0f0] text-[#b33232]',
  controlnet: 'bg-[#eefbf6] text-[#1f8952]',
  upscaling: 'bg-[#ede8ff] text-[#5b32b3]',
}

type FeatureToggleConfig = {
  id: string
  label: string
  description: string
  icon: React.ComponentType<any>
  gradient: string
  defaultOn: boolean
}

const FEATURE_TOGGLES: FeatureToggleConfig[] = [
  {
    id: 'controlnet',
    label: 'ControlNet Guidance',
    description: 'Inject pose, depth, or scribble guides to lock composition.',
    icon: Cpu,
    gradient: 'linear-gradient(135deg, rgba(66,88,216,0.18) 0%, rgba(128,152,255,0.28) 100%)',
    defaultOn: false,
  },
  {
    id: 'high-res-fix',
    label: 'High-Res Refinement',
    description: 'Two-stage diffusion pass for crisp edges and micro-detail.',
    icon: Brush,
    gradient: 'linear-gradient(135deg, rgba(255,168,112,0.16) 0%, rgba(255,214,163,0.28) 100%)',
    defaultOn: true,
  },
  {
    id: 'style-transfer',
    label: 'Style Transfer',
    description: 'Blend reference palettes and textures into the render.',
    icon: Palette,
    gradient: 'linear-gradient(135deg, rgba(192,132,252,0.16) 0%, rgba(236,201,255,0.3) 100%)',
    defaultOn: false,
  },
  {
    id: 'smart-upscale',
    label: 'Smart Upscale',
    description: '4× latent upscaling with edge-aware sharpening.',
    icon: ImageIcon,
    gradient: 'linear-gradient(135deg, rgba(58,175,169,0.16) 0%, rgba(222,242,241,0.32) 100%)',
    defaultOn: true,
  },
  {
    id: 'face-enhance',
    label: 'Face Enhance',
    description: 'Refine facial features and skin textures.',
    icon: User,
    gradient: 'linear-gradient(135deg, rgba(255, 105, 135, 0.16) 0%, rgba(255, 182, 193, 0.28) 100%)',
    defaultOn: false,
  },
  {
    id: 'color-correction',
    label: 'Color Correction',
    description: 'Adjust color balance and saturation.',
    icon: Color,
    gradient: 'linear-gradient(135deg, rgba(255, 255, 0, 0.16) 0%, rgba(255, 255, 128, 0.28) 100%)',
    defaultOn: false,
  },
]

type FeatureToggleId = FeatureToggleConfig['id']
type FeatureToggleState = Record<FeatureToggleId, boolean>

const FEATURE_LOOKUP = FEATURE_TOGGLES.reduce<Record<FeatureToggleId, FeatureToggleConfig>>((acc, toggle) => {
  acc[toggle.id] = toggle
  return acc
}, {} as Record<FeatureToggleId, FeatureToggleConfig>)

const PROVIDER_LOOKUP = MODEL_PROVIDERS.reduce<Record<string, ModelProviderMeta>>((acc, provider) => {
  acc[provider.id] = provider
  return acc
}, {} as Record<string, ModelProviderMeta>)

const MODEL_LOOKUP = MODEL_PROVIDERS.reduce<Record<string, Record<string, ModelDefinition>>>((acc, provider) => {
  acc[provider.id] = provider.models.reduce((modelAcc, model) => {
    modelAcc[model.id] = model
    return modelAcc
  }, {} as Record<string, ModelDefinition>)
  return acc
}, {} as Record<string, Record<string, ModelDefinition>>)

function resolveModelMeta(providerId: string, modelId: string) {
  const provider = PROVIDER_LOOKUP[providerId]
  const model = MODEL_LOOKUP[providerId]?.[modelId]
  return { provider, model }
}

const DEFAULT_PROVIDER_ID = 'stability'
const DEFAULT_MODEL_ID = 'sdxl-base-1-0'

type PromptSection = {
  id: string
  label: string
  description: string
  chips: string[]
}

const PROMPT_SECTIONS: PromptSection[] = [
  {
    id: 'subject',
    label: 'Subject Focus',
    description: 'Anchor the hero of the frame — people, products, creatures.',
    chips: [
      'Hero product hovering mid-air, exploded view',
      'Portrait of a visionary director staring into neon reflections',
      'Dynamic sports athlete frozen mid-stride, motion trails',
      'Architectural marvel emerging from misty valley',
    ],
  },
  {
    id: 'composition',
    label: 'Composition & Camera',
    description: 'Play with angle, lens, and framing for cinematic structure.',
    chips: [
      'Ultra wide 14mm lens, low angle hero frame',
      '35mm anamorphic lens, shallow depth of field',
      'Overhead drone shot with leading lines converging',
      'Symmetrical composition, centered subject, rule of thirds lighting',
    ],
  },
  {
    id: 'lighting',
    label: 'Lighting & Atmosphere',
    description: 'Color temperature and volumetrics steer the mood.',
    chips: [
      'Soft volumetric fog pierced by golden hour sunlight',
      'Moody chiaroscuro lighting, deep contrast shadows',
      'Bioluminescent glow with cool rim light',
      'Neon cyberpunk palette, magenta and cyan rim lights',
    ],
  },
  {
    id: 'materials',
    label: 'Materials & Rendering',
    description: 'Surface treatments, simulation styles, and finishing passes.',
    chips: [
      'Hyperreal octane render, subsurface scattering on skin',
      'Painterly gouache textures with visible brushstrokes',
      'Clay render maquette with studio grey backdrop',
      'Unreal Engine cinematic render with ray traced reflections',
    ],
  },
  {
    id: 'post',
    label: 'Post FX & Narrative',
    description: 'Add motion cues, narrative elements, and finishing touches.',
    chips: [
      'Long exposure light trails weaving through the scene',
      'Floating UI holograms annotating key features',
      'Epic dust particles and embers swirling around subject',
      'Storyboard caption overlay, minimalist typography',
    ],
  },
]

const VARIATION_STRENGTH_PRESETS = [0.15, 0.35, 0.6, 0.85]

type GeneratedImage = {
  id: string
  url: string
  prompt: string
  negativePrompt: string
  styleId: string
  createdAt: number
  seed: number
  aspectRatioId: string
  providerId: string
  modelId: string
  featureIds: FeatureToggleId[]
  metadata?: {
    generationTime?: number
    guidance?: number
    steps?: number
    cost?: number
    resolution?: { width: number; height: number }
  }
}

function getAspectRatioValue(aspectRatioId: string): string {
  if (!aspectRatioId || !aspectRatioId.includes(':')) {
    return '1 / 1'
  }
  return aspectRatioId.replace(':', ' / ')
}

export default function TextToImagePage() {
  const [prompt, setPrompt] = useState('')
  const [negativePrompt, setNegativePrompt] = useState('blurry, low quality, distorted, duplicate limbs, watermark, text, signature, jpeg artifacts, noisy, ugly, deformed, bad anatomy')
  const [selectedStyle, setSelectedStyle] = useState<string>('cinematic')
  const [aspectRatio, setAspectRatio] = useState<string>('16:9')
  const [guidance, setGuidance] = useState<number>(8)
  const [steps, setSteps] = useState<number>(30)
  const [seed, setSeed] = useState<number>(() => Math.round(Math.random() * 10_000))
  const [variationStrength, setVariationStrength] = useState<number>(0.35)
  const [providerId, setProviderId] = useState<string>(DEFAULT_PROVIDER_ID)
  const [modelId, setModelId] = useState<string>(DEFAULT_MODEL_ID)
  const [modelFilter, setModelFilter] = useState<'all' | string>('all')
  const [modelSearch, setModelSearch] = useState('')
  const [featureToggles, setFeatureToggles] = useState<FeatureToggleState>(() =>
    FEATURE_TOGGLES.reduce<FeatureToggleState>((acc, toggle) => {
      acc[toggle.id] = Boolean(toggle.defaultOn)
      return acc
    }, {} as FeatureToggleState)
  )
  const [promptAssistInput, setPromptAssistInput] = useState('')
  const [promptAssistError, setPromptAssistError] = useState<string | null>(null)
  const [assistInput, setAssistInput] = useState('')
  const [assistLoading, setAssistLoading] = useState(false)
  const [assistOutput, setAssistOutput] = useState('')
  const [chipReference, setChipReference] = useState(false)
  const [chipEnhance, setChipEnhance] = useState(true)
  const [referenceFile, setReferenceFile] = useState<File | null>(null)
  const [referencePreviewUrl, setReferencePreviewUrl] = useState<string | null>(null)
  const [templateLibrary, setTemplateLibrary] = useState<StyleTemplate[]>(STYLE_TEMPLATES)
  const [templatesLoading, setTemplatesLoading] = useState(false)
  const [templatesError, setTemplatesError] = useState<string | null>(null)
  const [styleSidebarTab, setStyleSidebarTab] = useState<'templates' | 'favorites'>('templates')
  const [activePromptSection, setActivePromptSection] = useState<string>('subject')
  const [promptAssistLoading, setPromptAssistLoading] = useState(false)
  const [promptAssistProvider, setPromptAssistProvider] = useState<'nova' | 'openai' | 'stability'>('nova')
  const [promptAssistReference, setPromptAssistReference] = useState(false)
  const [promptAssistAudio, setPromptAssistAudio] = useState(false)
  const [promptAssistEnhance, setPromptAssistEnhance] = useState(true)
  const [negativeSuggestionsOpen, setNegativeSuggestionsOpen] = useState(false)
  const [batchSize, setBatchSize] = useState<number>(4)
  const [autoEnhance, setAutoEnhance] = useState(true)
  const [activeStudioView, setActiveStudioView] = useState<'workspace' | 'history'>('workspace')
  const [activeNavTab, setActiveNavTab] = useState<NavTabKey>('public')

  const [rightSidebarOpen, setRightSidebarOpen] = useState(true)

  const [baseImageFile, setBaseImageFile] = useState<File | null>(null)
  const [baseImageUrl, setBaseImageUrl] = useState<string | null>(null)
  const [generations, setGenerations] = useState<GeneratedImage[]>([])
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null)

  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null)

  const quickBaseImageInputRef = useRef<HTMLInputElement | null>(null)
  const referenceInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem('tti_right_sidebar_open')
      if (raw === '0') setRightSidebarOpen(false)
    } catch { }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem('tti_right_sidebar_open', rightSidebarOpen ? '1' : '0')
    } catch { }
  }, [rightSidebarOpen])

  const primaryGeneration = useMemo(() => {
    if (!generations.length) return null
    if (!selectedImageId) return generations[0]
    return generations.find((item) => item.id === selectedImageId) ?? generations[0]
  }, [generations, selectedImageId])

  const secondaryGenerations = useMemo(() => {
    if (!generations.length) return []
    const primaryId = primaryGeneration?.id
    return generations.filter((item) => item.id !== primaryId)
  }, [generations, primaryGeneration])

  const styleMeta = useMemo(() => STYLE_PRESETS.find((style) => style.id === selectedStyle) ?? STYLE_PRESETS[0], [selectedStyle])

  const aspectMeta = useMemo(
    () => ASPECT_RATIOS.find((ratio) => ratio.id === aspectRatio) ?? ASPECT_RATIOS[0],
    [aspectRatio]
  )

  const { provider: selectedProvider, model: selectedModel } = useMemo(
    () => resolveModelMeta(providerId, modelId),
    [providerId, modelId]
  )

  const featureToggleCount = useMemo(
    () => Object.values(featureToggles).filter(Boolean).length,
    [featureToggles]
  )

  const activeFeatureIds = useMemo(
    () =>
      Object.entries(featureToggles)
        .filter(([, enabled]) => enabled)
        .map(([id]) => id as FeatureToggleId),
    [featureToggles]
  )

  const modelsForProvider = selectedProvider?.models ?? []

  useEffect(() => {
    if (!modelsForProvider.length) return
    const hasSelectedModel = modelsForProvider.some((model) => model.id === modelId)
    if (!hasSelectedModel) {
      setModelId(modelsForProvider[0]?.id ?? DEFAULT_MODEL_ID)
    }
  }, [modelsForProvider, modelId])

  const filteredModelOptions = useMemo(() => {
    const query = modelSearch.trim().toLowerCase()

    return MODEL_OPTIONS.filter(({ provider, model }) => {
      const haystack = [
        model.label,
        model.description,
        model.strengths.join(' '),
        provider.name,
        provider.vendor,
        provider.tagline,
        provider.capabilities.join(' '),
      ]
        .join(' ')
        .toLowerCase()

      const hasKeywords = (keywords: string[]) => keywords.some((keyword) => haystack.includes(keyword))

      const matchesFilter =
        modelFilter === 'all' ||
        (modelFilter === 'realistic' && hasKeywords(MODEL_FILTER_KEYWORDS.realistic)) ||
        (modelFilter === 'upscaling' && (provider.capabilities.includes('upscaling') || hasKeywords(MODEL_FILTER_KEYWORDS.upscaling))) ||
        (modelFilter === 'editing' && (
          provider.capabilities.some((capability) => capability === 'inpainting' || capability === 'outpainting') ||
          hasKeywords(MODEL_FILTER_KEYWORDS.editing)
        )) ||
        (modelFilter === 'fast' && hasKeywords(MODEL_FILTER_KEYWORDS.fast))

      if (!matchesFilter) {
        return false
      }

      if (!query) {
        return true
      }

      return haystack.includes(query)
    })
  }, [modelFilter, modelSearch])

  const selectedModelBadge = formatModelBadge(selectedModel?.status)

  const handleFeatureToggle = useCallback((id: FeatureToggleId) => {
    setFeatureToggles((previous) => ({
      ...previous,
      [id]: !previous[id],
    }))
  }, [])

  const handlePromptChip = useCallback((chip: string) => {
    setPrompt((previous) => {
      if (!previous.trim()) return chip
      const hasChip = previous.toLowerCase().includes(chip.toLowerCase())
      return hasChip ? previous : `${previous.trim()}\n${chip}`
    })
  }, [])

  const handleNegativeSuggestion = useCallback((suggestion: string) => {
    setNegativePrompt((previous) => {
      if (!previous.trim()) return suggestion
      const hasSuggestion = previous.toLowerCase().includes(suggestion.toLowerCase())
      return hasSuggestion ? previous : `${previous.trim()}, ${suggestion}`
    })
  }, [])

  const handleRandomPrompt = useCallback(() => {
    if (!SAMPLE_PROMPTS.length) return
    const randomIndex = Math.floor(Math.random() * SAMPLE_PROMPTS.length)
    const sample = SAMPLE_PROMPTS[randomIndex]
    setPrompt(sample)
  }, [])

  const activeSection = useMemo(
    () => PROMPT_SECTIONS.find((section) => section.id === activePromptSection) ?? PROMPT_SECTIONS[0],
    [activePromptSection]
  )

  const primaryGenerationMeta = useMemo(() => {
    if (!primaryGeneration) return { provider: undefined, model: undefined }
    return resolveModelMeta(primaryGeneration.providerId, primaryGeneration.modelId)
  }, [primaryGeneration])

  const ProviderIcon = selectedProvider?.icon ?? Sparkles

  const activeAssistTags = useMemo(() => {
    const tags: string[] = []
    if (promptAssistReference || chipReference) tags.push('reference')
    if (promptAssistAudio) tags.push('audio')
    if (promptAssistEnhance || chipEnhance) tags.push('enhance')
    return tags
  }, [promptAssistReference, promptAssistAudio, promptAssistEnhance, chipReference, chipEnhance])

  const promptAssistProviderLabel = useMemo(() => {
    switch (promptAssistProvider) {
      case 'openai':
        return 'OpenAI'
      case 'stability':
        return 'Stability'
      case 'nova':
      default:
        return 'Nova'
    }
  }, [promptAssistProvider])

  const stats = useMemo(() => {
    const total = generations.length
    const cinematicCount = generations.filter((item) => item.styleId === 'cinematic').length
    const uniqueSeeds = new Set(generations.map((item) => item.seed)).size
    const providerCounts = generations.reduce<Record<string, number>>((acc, item) => {
      acc[item.providerId] = (acc[item.providerId] ?? 0) + 1
      return acc
    }, {})
    const topProviderId = Object.entries(providerCounts).sort((a, b) => b[1] - a[1])[0]?.[0]
    const topProvider = topProviderId ? PROVIDER_LOOKUP[topProviderId] : undefined
    const totalCost = generations.reduce((sum, item) => {
      const model = MODEL_PROVIDERS.find(p => p.models.some(m => m.id === item.modelId))?.models.find(m => m.id === item.modelId)
      const cost = parseFloat(model?.cost?.replace(/[^0-9.]/g, '') || '0')
      return sum + cost
    }, 0)
    const timedGenerations = generations.filter((item) => item.metadata?.generationTime)
    const avgGenerationTime = timedGenerations.length
      ? timedGenerations.reduce((sum, item) => sum + (item.metadata?.generationTime ?? 0), 0) / timedGenerations.length
      : null
    return {
      total,
      cinematicCount,
      uniqueSeeds,
      lastUpdated: generations[0]?.createdAt ?? null,
      topProvider,
      totalCost: totalCost.toFixed(1),
      avgGenerationTime: avgGenerationTime !== null ? avgGenerationTime.toFixed(1) : null,
    }
  }, [generations])

  const promptCharacterCount = useMemo(() => prompt.length, [prompt])
  const promptWordCount = useMemo(() => {
    if (!prompt.trim()) return 0
    return prompt.trim().split(/\s+/).filter(Boolean).length
  }, [prompt])

  const negativeCharacterCount = useMemo(() => negativePrompt.length, [negativePrompt])
  const negativeWordCount = useMemo(() => {
    if (!negativePrompt.trim()) return 0
    return negativePrompt.trim().split(/\s+/).filter(Boolean).length
  }, [negativePrompt])

  const hasReferencePreview = Boolean(chipReference && referenceFile && referencePreviewUrl)

  const revokeUrl = useCallback((url: string | null) => {
    if (url) URL.revokeObjectURL(url)
  }, [])

  const handleBaseImage = useCallback(
    (file: File | null) => {
      if (!file) {
        setBaseImageFile(null)
        revokeUrl(baseImageUrl)
        setBaseImageUrl(null)
        return
      }

      if (!file.type.startsWith('image/')) {
        setError('Upload a valid image (PNG, JPG, or WEBP).')
        return
      }

      if (file.size > 20 * 1024 * 1024) {
        setError('Base image too large. Keep under 20MB.')
        return
      }

      setError(null)
      setBaseImageFile(file)
      revokeUrl(baseImageUrl)
      setBaseImageUrl(URL.createObjectURL(file))
    },
    [baseImageUrl, revokeUrl]
  )

  const onBaseDrop: React.DragEventHandler<HTMLDivElement> = useCallback(
    (event) => {
      event.preventDefault()
      const file = event.dataTransfer.files?.[0] ?? null
      handleBaseImage(file)
    },
    [handleBaseImage]
  )

  const generateImages = useCallback(async () => {
    const quickPrompt = assistInput.trim()
    const architectPrompt = prompt.trim()
    const promptToSend = quickPrompt || architectPrompt

    if (!promptToSend) {
      setError('Enter a descriptive prompt to generate imagery.')
      return
    }

    try {
      setIsGenerating(true)
      setError(null)

      if (providerId === 'bytez') {
        if (baseImageFile) {
          setError('Bytez is configured for text-to-image only. Remove the base image to continue.')
          return
        }
      }

      if (providerId === 'pollinations') {
        if (baseImageFile) {
          setError('Pollinations keyless mode does not support base-image workflows. Remove the base image to continue.')
          return
        }

        if (quickPrompt) {
          setPrompt(quickPrompt)
        }

        const timestamp = Date.now()
        const mapped = Array.from({ length: Math.max(1, batchSize) }).map((_, index) => {
          const itemSeed = seed + index
          const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(promptToSend)}?seed=${encodeURIComponent(String(itemSeed))}`
          return {
            id: `${timestamp}-${index}`,
            url,
            prompt: promptToSend,
            negativePrompt,
            styleId: selectedStyle,
            createdAt: timestamp,
            seed: itemSeed,
            aspectRatioId: aspectMeta.id,
            providerId,
            modelId,
            featureIds: activeFeatureIds,
          }
        })

        setGenerations((prev) => [...mapped, ...prev])
        setSelectedImageId(mapped[0]?.id ?? null)
        return
      }

      // If the user typed into the bottom bar, treat that as the source of truth
      if (quickPrompt) {
        setPrompt(quickPrompt)
      }

      const form = new FormData()
      form.append('prompt', promptToSend)
      form.append('negativePrompt', negativePrompt)
      form.append('style', selectedStyle)
      form.append('guidance', String(guidance))
      form.append('steps', String(steps))
      form.append('seed', String(seed))
      form.append('aspectRatio', aspectMeta.id)
      form.append('variation', String(variationStrength))
      form.append('providerId', providerId)
      form.append('modelId', modelId)
      form.append('features', JSON.stringify(activeFeatureIds))
      if (baseImageFile) form.append('image', baseImageFile)

      const response = await fetch('/api/tti', {
        method: 'POST',
        body: form,
      })

      if (!response.ok) {
        throw new Error(await response.text())
      }

      const payload = (await response.json()) as {
        success?: boolean
        images?: { url: string; seed?: number }[]
        message?: string
      }

      if (!payload?.success || !payload.images?.length) {
        throw new Error(payload?.message || 'No images returned from generator.')
      }

      const timestamp = Date.now()
      const mapped = payload.images.map((item, index) => ({
        id: `${timestamp}-${index}`,
        url: item.url,
        prompt: promptToSend,
        negativePrompt,
        styleId: selectedStyle,
        createdAt: timestamp,
        seed: item.seed ?? seed + index,
        aspectRatioId: aspectMeta.id,
        providerId,
        modelId,
        featureIds: activeFeatureIds,
      }))

      setGenerations((prev) => [...mapped, ...prev])
      setSelectedImageId(mapped[0]?.id ?? null)
    } catch (err) {
      console.error('[TTI] generation fallback:', err)
      setError(err instanceof Error ? err.message : 'Failed to generate. Using placeholder preview.')
    } finally {
      setIsGenerating(false)
    }
  }, [activeFeatureIds, aspectMeta.id, assistInput, guidance, modelId, negativePrompt, prompt, providerId, seed, selectedStyle, steps, variationStrength, baseImageFile])

  const copyPrompt = useCallback(async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedPromptId(id)
      setTimeout(() => setCopiedPromptId(null), 1600)
    } catch (err) {
      console.error('Copy failed', err)
    }
  }, [])

  const downloadImage = useCallback((url: string, name: string) => {
    const link = document.createElement('a')
    link.href = url
    link.download = name
    document.body.appendChild(link)
    link.click()
    link.remove()
  }, [])

  const shareImage = useCallback((url: string) => {
    if (navigator.share) {
      navigator.share({ title: 'Generated Image', url }).catch(() => { })
    } else {
      window.open(url, '_blank', 'noopener')
    }
  }, [])

  const randomizeSeed = useCallback(() => {
    setSeed(Math.round(Math.random() * 10_000))
  }, [])

  const enhancePrompt = useCallback(
    async (basePrompt?: string) => {
      const targetPrompt = (basePrompt ?? prompt).trim()
      if (!targetPrompt) {
        setPromptAssistError('Start with a vivid concept before enhancing it.')
        return
      }

      try {
        setPromptAssistLoading(true)
        setPromptAssistError(null)

        const response = await fetch('/api/enhance-prompt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: targetPrompt,
            provider: promptAssistProvider,
            tags: activeAssistTags,
          }),
        })

        if (!response.ok) {
          throw new Error(await response.text())
        }

        const data = (await response.json()) as { enhancedPrompt?: string }
        if (data?.enhancedPrompt) {
          setPrompt(data.enhancedPrompt.trim())
        }
      } catch (err) {
        setPromptAssistError(err instanceof Error ? err.message : 'Unable to enhance prompt right now.')
      } finally {
        setPromptAssistLoading(false)
      }
    },
    [activeAssistTags, prompt, promptAssistProvider]
  )

  const handlePromptAssistSubmit = useCallback(() => {
    const instructions = promptAssistInput.trim()
    if (!instructions) return

    const tagLabels = activeAssistTags.map((tag) => {
      switch (tag) {
        case 'reference':
          return 'Reference'
        case 'audio':
          return 'Audio'
        case 'enhance':
          return 'Enhance'
        default:
          return tag
      }
    })

    const tags = tagLabels.length ? `\n\n[${tagLabels.join(' | ')}]` : ''
    const composed = `${prompt.trim() ? `${prompt.trim()}\n\n` : ''}${instructions}${tags}`
    setPrompt(composed)
    setPromptAssistInput('')
    void enhancePrompt(composed)
  }, [activeAssistTags, enhancePrompt, prompt, promptAssistInput])

  useEffect(() => {
    if (promptAssistError) {
      const timeout = setTimeout(() => setPromptAssistError(null), 3200)
      return () => clearTimeout(timeout)
    }
    return undefined
  }, [promptAssistError])

  useEffect(() => {
    return () => {
      revokeUrl(baseImageUrl)
    }
  }, [baseImageUrl, revokeUrl])

  const renderPromptArchitectTools = () => (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border/50 bg-card/40 px-6 py-6 shadow-xl backdrop-blur-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Prompt architect</h3>
            <p className="mt-1 text-xs text-muted-foreground">Describe the scene, subject, composition, lighting, and post effects you want.</p>
          </div>
          <div className="flex items-center gap-3 text-[0.65rem] uppercase tracking-[0.28em] text-muted-foreground/70">
            <span>{promptWordCount} words</span>
            <span>{promptCharacterCount} chars</span>
          </div>
        </div>
        <div className="mt-4 space-y-3">
          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'enter') {
                event.preventDefault()
                void generateImages()
              }
            }}
            placeholder="Ultra wide shot of ..."
            rows={6}
            className="w-full resize-none rounded-2xl border border-input bg-background/50 px-4 py-3 text-sm text-foreground shadow-inner outline-none transition focus:border-primary focus:bg-background focus:ring-1 focus:ring-primary/20"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleRandomPrompt}
              className="rounded-full border border-border/50 bg-secondary/30 px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-foreground transition hover:border-primary hover:text-primary"
            >
              <Sparkles className="mr-2 h-3.5 w-3.5" /> Surprise me
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => enhancePrompt()}
              disabled={promptAssistLoading}
              className="rounded-full border border-border/50 bg-secondary/30 px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-foreground transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {promptAssistLoading ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Wand2 className="mr-2 h-3.5 w-3.5" />} Enhance
            </Button>
          </div>
        </div>
      </section>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-[0.62rem] uppercase tracking-[0.28em] text-muted-foreground/70">
          {PROMPT_SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => setActivePromptSection(section.id)}
              className={cn(
                'rounded-full border px-3 py-1 font-semibold transition',
                activePromptSection === section.id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-transparent bg-secondary/50 text-secondary-foreground hover:bg-secondary'
              )}
            >
              {section.label}
            </button>
          ))}
        </div>
        <div className="rounded-2xl border border-border/50 bg-secondary/20 px-4 py-4">
          <div>
            <p className="text-sm font-semibold text-foreground">{activeSection.label}</p>
            <p className="text-xs text-muted-foreground">{activeSection.description}</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {activeSection.chips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => handlePromptChip(chip)}
                className="rounded-full border border-border/50 bg-background px-3 py-1 text-xs font-medium text-muted-foreground transition hover:border-primary hover:text-primary hover:bg-primary/5"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )

  const renderStylingControls = () => (
    <section className="rounded-2xl border border-border/50 bg-card/40 px-6 py-6 shadow-xl backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Styling & render engine</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Choose the aesthetic, aspect ratio, model provider, and specific model.
          </p>
        </div>
        <span className="rounded-full bg-secondary/50 px-3 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.28em] text-primary">
          {styleMeta.label}
        </span>
      </div>

      <div className="mt-4 space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground/70">Style presets</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {STYLE_PRESETS.map((style) => (
              <button
                key={style.id}
                type="button"
                onClick={() => setSelectedStyle(style.id)}
                className={cn(
                  'rounded-2xl border p-4 text-left transition hover:-translate-y-0.5',
                  selectedStyle === style.id
                    ? 'border-primary bg-background shadow-lg shadow-primary/10'
                    : 'border-transparent bg-secondary/30 hover:border-border/60 hover:bg-secondary/50'
                )}
                style={{ backgroundImage: selectedStyle === style.id ? undefined : style.gradient }}
              >
                <p className="text-sm font-semibold text-foreground">{style.label}</p>
                <p className="mt-2 text-xs text-muted-foreground">{style.description}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground/70">Aspect ratio</p>
            <div className="flex flex-wrap gap-2">
              {ASPECT_RATIOS.map((ratio) => (
                <button
                  key={ratio.id}
                  type="button"
                  onClick={() => setAspectRatio(ratio.id)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] transition',
                    aspectRatio === ratio.id
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border/50 bg-secondary/30 text-foreground hover:border-primary hover:text-primary'
                  )}
                >
                  {ratio.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground/70">Provider</p>
            <div className="grid gap-2">
              {MODEL_PROVIDERS.map((provider) => (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => {
                    setProviderId(provider.id)
                    setModelId(provider.models[0]?.id ?? DEFAULT_MODEL_ID)
                  }}
                  className={cn(
                    'flex flex-col gap-2 rounded-2xl border px-4 py-3 text-left transition hover:-translate-y-0.5',
                    providerId === provider.id
                      ? 'border-primary bg-card text-foreground shadow-md'
                      : 'border-border/40 bg-secondary/20 hover:border-border/80'
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-foreground">{provider.name}</p>
                      <p className="text-xs text-muted-foreground">{provider.tagline}</p>
                    </div>
                    <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-border/50 bg-background shadow-sm">
                      {provider.logo ? (
                        <img src={provider.logo} alt={`${provider.name} logo`} className="h-6 w-6 object-contain" />
                      ) : provider.icon ? (
                        <provider.icon className="h-5 w-5 text-primary" />
                      ) : (
                        <Sparkles className="h-5 w-5 text-primary" />
                      )}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground/70">Models</p>
          <div className="grid gap-3 md:grid-cols-2">
            {modelsForProvider.map((model) => (
              <button
                key={model.id}
                type="button"
                onClick={() => setModelId(model.id)}
                className={cn(
                  'rounded-2xl border px-4 py-3 text-left transition hover:-translate-y-0.5',
                  modelId === model.id
                    ? 'border-primary bg-card shadow-md'
                    : 'border-border/40 bg-secondary/20 hover:border-border/80'
                )}
              >
                <p className="text-sm font-semibold text-foreground">{model.label}</p>
                <p className="mt-1 text-xs text-muted-foreground">{model.description}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-border/50 bg-secondary/20 px-4 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground/70">Seed & variation</p>
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  value={seed}
                  onChange={(event) => setSeed(Number(event.target.value))}
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary/20"
                />
                <button
                  type="button"
                  onClick={randomizeSeed}
                  className="inline-flex items-center justify-center rounded-full border border-border/50 bg-background p-2 text-primary transition hover:border-primary hover:text-primary hover:bg-primary/5"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Variation strength</span>
                  <span>{variationStrength.toFixed(2)}</span>
                </div>
                <Slider
                  value={[variationStrength]}
                  min={0}
                  max={1}
                  step={0.01}
                  onValueChange={([value]) => setVariationStrength(value)}
                  className="py-1"
                />
                <div className="flex flex-wrap gap-2">
                  {VARIATION_STRENGTH_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setVariationStrength(preset)}
                      className={cn(
                        'rounded-full px-3 py-1 text-xs font-semibold transition',
                        Math.abs(variationStrength - preset) < 0.001
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                      )}
                    >
                      {preset.toFixed(2)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-border/50 bg-secondary/20 px-4 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground/70">Guidance scale</p>
            <div className="rounded-xl border border-border/50 bg-background/50 p-4">
              <Slider
                value={[guidance]}
                min={1}
                max={20}
                step={0.1}
                onValueChange={([value]) => setGuidance(Number(value.toFixed(1)))}
                className="py-1"
              />
              <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                <span>Balance creativity and control</span>
                <span className="font-semibold text-foreground">{guidance.toFixed(1)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )

  const renderNegativePromptTools = () => (
    <section className="rounded-2xl border border-border/50 bg-card/40 px-6 py-6 shadow-xl backdrop-blur-sm">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Negative prompt</h3>
          <p className="mt-1 text-xs text-muted-foreground">Specify what to avoid: artifacts, bad anatomy, unwanted styles, etc.</p>
        </div>
        <div className="flex items-center gap-3 text-[0.65rem] uppercase tracking-[0.28em] text-muted-foreground/70">
          <span>{negativeWordCount} words</span>
          <span>{negativeCharacterCount} chars</span>
        </div>
      </div>
      <textarea
        value={negativePrompt}
        onChange={(event) => setNegativePrompt(event.target.value)}
        rows={4}
        className="mt-4 w-full resize-none rounded-2xl border border-input bg-background/50 px-4 py-3 text-sm text-foreground shadow-inner outline-none transition focus:border-primary focus:bg-background focus:ring-1 focus:ring-primary/20"
        placeholder="blurry, low quality, distorted, ..."
      />
      <div className="mt-4 space-y-3">
        <button
          type="button"
          onClick={() => setNegativeSuggestionsOpen((value) => !value)}
          className="inline-flex items-center gap-2 rounded-full border border-border/50 bg-secondary/30 px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-foreground transition hover:border-primary hover:text-primary"
        >
          <BadgeInfo className="h-3.5 w-3.5" /> {negativeSuggestionsOpen ? 'Hide' : 'Show'} library
        </button>
        {negativeSuggestionsOpen ? (
          <div className="flex flex-wrap gap-2">
            {NEGATIVE_PROMPT_LIBRARY.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => handleNegativeSuggestion(item)}
                className="rounded-full border border-border/50 bg-background px-3 py-1 text-xs font-medium text-muted-foreground transition hover:border-primary hover:text-primary hover:bg-primary/5"
              >
                {item}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  )

  const renderStyleLibrary = () => (
    <section className="rounded-2xl border border-border/50 bg-card/40 px-6 py-6 shadow-xl backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-muted-foreground/70">Style Library</p>
          <h3 className="text-lg font-semibold text-foreground">Image DNA</h3>
        </div>
        <div className="inline-flex rounded-full border border-border/50 bg-secondary/30 p-0.5 shadow-sm">
          <button
            type="button"
            onClick={() => setStyleSidebarTab('templates')}
            className={cn(
              'rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.28em] transition',
              styleSidebarTab === 'templates'
                ? 'bg-primary text-primary-foreground shadow-md'
                : 'text-muted-foreground hover:bg-secondary/80'
            )}
          >
            Templates
          </button>
          <button
            type="button"
            onClick={() => setStyleSidebarTab('favorites')}
            className={cn(
              'rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.28em] transition',
              styleSidebarTab === 'favorites'
                ? 'bg-primary text-primary-foreground shadow-md'
                : 'text-muted-foreground hover:bg-secondary/80'
            )}
          >
            Favorites
          </button>
        </div>
      </div>

      <div className="mt-5 space-y-5">
        {styleSidebarTab === 'templates' ? (
          <>
            {templatesError ? (
              <div className="rounded-xl border border-[#ffe4d6] bg-[#fff8f3] px-3 py-2 text-[10px] text-[#b46a3d]">{templatesError}</div>
            ) : null}

            {templatesLoading ? (
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="aspect-[4/3] animate-pulse rounded-2xl border border-[#e6ebff] bg-gradient-to-br from-white via-[#f7f8ff] to-white" />
                ))}
              </div>
            ) : null}

            <div
              className={cn(
                'grid grid-cols-2 gap-3',
                templatesLoading ? 'pointer-events-none opacity-60' : ''
              )}
            >
              {templateLibrary.map((template) => {
                const isActive = selectedStyle === template.styleId
                return (
                  <div
                    key={template.id}
                    className={cn(
                      'group relative aspect-[3/2] overflow-hidden rounded-[20px] text-left transition',
                      isActive
                        ? 'ring-2 ring-primary shadow-lg shadow-primary/20'
                        : 'hover:ring-2 hover:ring-primary/50 hover:shadow-lg'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStyle(template.styleId)
                        setAspectRatio(template.ratio)
                      }}
                      className="absolute inset-0 z-10 h-full w-full"
                      aria-label={`Select ${template.styleId} style`}
                    />
                    {template.previewUrl ? (
                      <img
                        src={template.previewUrl}
                        alt={template.title}
                        className="absolute inset-0 h-full w-full rounded-[20px] object-cover transition duration-300 group-hover:scale-105"
                        loading="lazy"
                      />
                    ) : (
                      <span
                        className={cn(
                          'absolute inset-0 flex items-center justify-center rounded-[20px] text-xs font-semibold uppercase tracking-[0.32em] text-white',
                          template.accent
                        )}
                      >
                        {template.styleId}
                      </span>
                    )}
                    <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 rounded-b-[20px] bg-gradient-to-t from-[#040821]/85 via-[#040821]/35 to-transparent px-3 py-2">
                      <span className="text-[12px] font-bold uppercase tracking-[0.28em] text-white line-clamp-2">
                        {template.styleId}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        // TODO: Add to favorites logic
                      }}
                      className="pointer-events-auto absolute right-2 top-2 z-20 inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/20 opacity-0 backdrop-blur transition-all group-hover:opacity-100 hover:bg-white/30 hover:scale-110"
                      aria-label={`Add ${template.styleId} to favorites`}
                    >
                      <Star className="h-3.5 w-3.5 text-white transition-colors hover:text-yellow-300" />
                    </button>
                  </div>
                )
              })}
            </div>
          </>
        ) : (
          <div className="flex h-full items-center justify-center text-[11px] text-[#8b96c1]">
            Save looks you love to build a favorites rack.
          </div>
        )}
      </div>
    </section>
  )

  const renderSessionActions = () => (
    <div className="rounded-2xl border border-border/50 bg-card/40 px-5 py-5 shadow-xl backdrop-blur-sm">
      <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Session Actions</p>
      <div className="mt-4 flex flex-col gap-3">
        <Button
          variant="outline"
          onClick={() => {
            setGenerations([])
            setSelectedImageId(null)
          }}
          className="rounded-full border border-border/50 bg-secondary/30 px-6 py-3 text-sm font-semibold text-foreground transition hover:border-primary hover:text-primary"
        >
          Clear Session
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setPrompt('')
            setNegativePrompt('')
            setSelectedStyle('cinematic')
            setAspectRatio('16:9')
            setGuidance(8)
            setSteps(30)
            setSeed(Math.round(Math.random() * 10_000))
            setVariationStrength(0.35)
            setProviderId(DEFAULT_PROVIDER_ID)
            setModelId(DEFAULT_MODEL_ID)
            setFeatureToggles(
              FEATURE_TOGGLES.reduce<FeatureToggleState>((acc, toggle) => {
                acc[toggle.id] = Boolean(toggle.defaultOn)
                return acc
              }, {} as FeatureToggleState)
            )
            setActivePromptSection('subject')
            setNegativeSuggestionsOpen(false)
            setBatchSize(4)
            setAutoEnhance(true)
            setActiveStudioView('workspace')
            setPromptAssistLoading(false)
            setPromptAssistProvider('nova')
            setPromptAssistReference(false)
            setPromptAssistAudio(false)
            setPromptAssistEnhance(true)
            setPromptAssistInput('')
            setPromptAssistError(null)
            setAssistInput('')
            setAssistOutput('')
            setBaseImageFile(null)
            revokeUrl(baseImageUrl)
            setBaseImageUrl(null)
            setIsGenerating(false)
            setError(null)
            setCopiedPromptId(null)
          }}
          className="rounded-full border border-border/50 bg-secondary/30 px-6 py-3 text-sm font-semibold text-foreground transition hover:border-primary hover:text-primary"
        >
          Reset All
        </Button>
        {
          error ? (
            <div className="flex items-center gap-2 rounded-full border border-[#ffd8d8] bg-[#fff2f2] px-4 py-2 text-xs text-[#c83636]">
              <BadgeInfo className="h-4 w-4" /> {error}
            </div>
          ) : null
        }
      </div >
    </div >
  )

  const handleReferenceFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0] ?? null

      if (!file) {
        setReferenceFile(null)
        revokeUrl(referencePreviewUrl)
        setReferencePreviewUrl(null)
        setChipReference(false)
        return
      }

      if (!file.type.startsWith('image/')) {
        setAssistOutput('Please upload an image file (PNG, JPG, or WEBP).')
        setChipReference(false)
        event.target.value = ''
        return
      }

      if (file.size > 25 * 1024 * 1024) {
        setAssistOutput('Image too large. Keep under 25MB.')
        setChipReference(false)
        event.target.value = ''
        return
      }

      setAssistOutput('')
      setReferenceFile(file)
      setChipReference(true)
      revokeUrl(referencePreviewUrl)
      setReferencePreviewUrl(URL.createObjectURL(file))
    },
    [referencePreviewUrl, revokeUrl]
  )

  const clearReference = useCallback(() => {
    setReferenceFile(null)
    revokeUrl(referencePreviewUrl)
    setReferencePreviewUrl(null)
    setChipReference(false)
    if (referenceInputRef.current) {
      referenceInputRef.current.value = ''
    }
  }, [referencePreviewUrl, revokeUrl])

  const askAssistant = useCallback(async () => {
    const instructions = assistInput.trim()
    if (!instructions) return

    try {
      setAssistLoading(true)

      const response = await fetch('/api/enhance-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          instructions,
          referenceImageName: chipReference && referenceFile ? referenceFile.name : undefined,
          tags: activeAssistTags,
        }),
      })

      if (!response.ok) {
        throw new Error(await response.text())
      }

      const data = (await response.json()) as { enhancedPrompt?: string; output?: string }
      if (data.enhancedPrompt) {
        setPrompt(data.enhancedPrompt.trim())
      }
      if (data.output) {
        setAssistOutput(data.output)
      }
      setAssistInput('')
    } catch (err) {
      console.error('[TTI] assistant request failed', err)
    } finally {
      setAssistLoading(false)
    }
  }, [activeAssistTags, assistInput, chipReference, prompt, referenceFile])

  return (
    <>
      <input
        ref={quickBaseImageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(event) => handleBaseImage(event.target.files?.[0] ?? null)}
      />
      <input
        ref={referenceInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleReferenceFileChange}
      />
      <div className="relative flex min-h-screen flex-col bg-background text-foreground">
        <div className="flex w-full justify-center border-b border-border/40 bg-background/70 px-6 py-6 backdrop-blur-xl supports-[backdrop-filter]:bg-background/20">
          <nav className="inline-flex items-center rounded-full border border-border/50 bg-card/30 p-1 shadow-lg backdrop-blur-md">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon
              const isActive = activeNavTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveNavTab(tab.id)}
                  className={cn(
                    'group inline-flex items-center gap-2 rounded-full px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.26em] transition',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/25'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                  )}
                  aria-pressed={isActive}
                >
                  <Icon className={cn('h-3.5 w-3.5', isActive ? 'text-white' : 'text-[#7c86c7] group-hover:text-[#4a6cff]')} />
                  {tab.label}
                </button>
              )
            })}
          </nav>
        </div>

        <div className="flex flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto">
            <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-6 pb-32 pt-10 sm:px-10 lg:px-12 xl:px-16">
              {activeNavTab === 'home' ? (
                <div>
                  <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-lg bg-primary/10">
                          <Brush className="w-5 h-5 text-primary" />
                        </div>
                        <p className="text-xs font-bold uppercase tracking-[0.32em] text-primary">Image Studio</p>
                      </div>
                      <h1 className="mt-3 text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary via-purple-500 to-blue-500">Text-to-Image</h1>
                      <p className="mt-3 max-w-2xl text-sm text-muted-foreground leading-relaxed">
                        Craft rich visual prompts and iterate on styles, aspect ratios, and seeds. Use negative prompts to keep generations clean and on-brand.
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-3 text-xs text-[#7b84ad]">
                      <div className="flex items-center gap-4 text-[0.7rem] uppercase tracking-[0.28em] text-[#9aa4d0]">
                        <span>{generations.length} renders</span>
                        <span>{stats.uniqueSeeds} seeds</span>
                      </div>
                    </div>
                  </header>

                  <div className="mt-10 flex justify-center">
                    <div className="w-full max-w-2xl space-y-6">
                      {primaryGeneration ? (
                        <section className="rounded-2xl border border-border/50 bg-card/40 px-6 py-6 shadow-xl backdrop-blur-sm">
                          <header className="mb-4 flex items-center justify-between">
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-muted-foreground/70">Latest output</p>
                              <h2 className="text-lg font-semibold text-foreground">Preview</h2>
                            </div>
                            <span className="text-[10px] uppercase tracking-[0.28em] text-[#9aa4d0]">{generations.length} items</span>
                          </header>
                          <div className="space-y-5">
                            <div className="overflow-hidden rounded-2xl border border-border/50 bg-secondary/10 p-3 shadow-inner">
                              <img
                                src={primaryGeneration.url}
                                alt="Most recent generation"
                                className="w-full rounded-xl border border-border/30 bg-background object-contain"
                              />
                              <div className="mt-3 space-y-2 text-[11px] text-muted-foreground">
                                <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.26em] text-muted-foreground/70">
                                  <span>Seed {primaryGeneration.seed}</span>
                                  <span>Aspect {primaryGeneration.aspectRatioId}</span>
                                  <span>{primaryGenerationMeta.provider?.name ?? 'Stability'}</span>
                                  <span>{primaryGenerationMeta.model?.label ?? primaryGeneration.modelId}</span>
                                </div>
                                <p className="text-sm leading-relaxed text-foreground whitespace-pre-line">{primaryGeneration.prompt}</p>
                                {primaryGeneration.negativePrompt ? (
                                  <p className="text-xs text-muted-foreground/80">
                                    <span className="font-semibold text-primary">Negative:</span> {primaryGeneration.negativePrompt}
                                  </p>
                                ) : null}
                                <div className="flex flex-wrap items-center gap-2 pt-3">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10"
                                    onClick={() => {
                                      void copyPrompt(primaryGeneration.prompt, primaryGeneration.id)
                                    }}
                                  >
                                    {copiedPromptId === primaryGeneration.id ? (
                                      <Check className="mr-2 h-3.5 w-3.5" />
                                    ) : (
                                      <Copy className="mr-2 h-3.5 w-3.5" />
                                    )}
                                    {copiedPromptId === primaryGeneration.id ? 'Copied' : 'Copy prompt'}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10"
                                    onClick={() => downloadImage(primaryGeneration.url, `${primaryGeneration.id}.png`)}
                                  >
                                    <Download className="mr-2 h-3.5 w-3.5" /> Download
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10"
                                    onClick={() => shareImage(primaryGeneration.url)}
                                  >
                                    <Share2 className="mr-2 h-3.5 w-3.5" /> Share
                                  </Button>
                                </div>
                              </div>
                            </div>

                            {secondaryGenerations.length ? (
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-muted-foreground/70">Recent renders</p>
                                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                  {secondaryGenerations.map((item) => (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onClick={() => setSelectedImageId(item.id)}
                                      className="flex gap-3 overflow-hidden rounded-2xl border border-border/50 bg-card/60 p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
                                    >
                                      <div className="relative h-20 w-20 overflow-hidden rounded-xl border border-border/50 bg-secondary/30">
                                        <img src={item.url} alt="Render thumbnail" className="h-full w-full object-cover" />
                                      </div>
                                      <div className="flex min-w-0 flex-1 flex-col text-left text-xs text-muted-foreground/80">
                                        <span className="font-semibold text-foreground">Seed {item.seed}</span>
                                        <span className="truncate text-muted-foreground/60">{item.prompt}</span>
                                        <span className="mt-1 text-[10px] uppercase tracking-[0.26em] text-[#9aa4d0]">Aspect {item.aspectRatioId}</span>
                                      </div>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ) : null}
                          </div>
                        </section>
                      ) : (
                        <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#dfe5ff] bg-[#f8f9ff] px-6 py-12 text-center text-sm text-[#8b96c1]">
                          <Wand2 className="mb-3 h-8 w-8 text-[#4a6cff]" />
                          Your creations will appear here once you generate your first image.
                        </section>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}

              {activeNavTab === 'history' ? (
                <section className="rounded-2xl border border-border/50 bg-card/40 px-6 py-6 shadow-xl backdrop-blur-sm">
                  <header className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-muted-foreground/70">Library</p>
                      <h2 className="text-xl font-semibold text-foreground">Your recent generations</h2>
                    </div>
                    <span className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground/70">{generations.length} items</span>
                  </header>
                  <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {generations.length ? (
                      generations.map((item) => (
                        <div key={item.id} className="flex flex-col gap-3 rounded-2xl border border-border/50 bg-card/60 p-3 shadow-sm transition hover:shadow-md hover:bg-card">
                          <img src={item.url} alt={item.prompt} className="h-48 w-full rounded-xl border border-border/30 object-cover" />
                          <div className="space-y-1 text-sm text-foreground">
                            <p className="font-semibold">Seed {item.seed}</p>
                            <p className="text-xs leading-relaxed text-muted-foreground line-clamp-3">{item.prompt}</p>
                            <p className="text-[10px] uppercase tracking-[0.26em] text-muted-foreground/60">Aspect {item.aspectRatioId}</p>
                          </div>
                          <div className="flex items-center gap-2 pt-2 text-xs">
                            <Button variant="ghost" size="sm" className="px-3 py-1.5 text-primary hover:bg-primary/10" onClick={() => downloadImage(item.url, `${item.id}.png`)}>
                              <Download className="mr-2 h-3.5 w-3.5" /> Download
                            </Button>
                            <Button variant="ghost" size="sm" className="px-3 py-1.5 text-primary hover:bg-primary/10" onClick={() => shareImage(item.url)}>
                              <Share2 className="mr-2 h-3.5 w-3.5" /> Share
                            </Button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="col-span-full flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/50 bg-secondary/20 px-6 py-10 text-center text-sm text-muted-foreground">
                        <ImageIcon className="mb-3 h-8 w-8 text-primary" />
                        No generations yet. Create something magical in the Home tab.
                      </div>
                    )}
                  </div>
                </section>
              ) : null}

              {activeNavTab === 'public' ? (
                <div className="space-y-6">
                  <header className="max-w-3xl">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-primary/70">Community Feed</p>
                    <h2 className="mt-2 text-3xl font-semibold text-foreground">Public showcase</h2>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-[0.68rem] uppercase tracking-[0.28em] text-muted-foreground/70">
                      <span>{generations.length} items</span>
                      <span className="hidden text-border sm:block">•</span>
                      <span className="text-[0.7rem] normal-case tracking-normal text-muted-foreground">Images keep their native aspect ratios so you can review compositions exactly as rendered.</span>
                    </div>
                  </header>

                  {generations.length ? (
                    <div className="columns-1 gap-5 sm:columns-2 xl:columns-3">
                      {generations.map((item) => {
                        return (
                          <article key={item.id} className="mb-5 break-inside-avoid">
                            <img
                              src={item.url}
                              alt={item.prompt}
                              className="block w-full h-auto rounded-[22px] border border-border/20 shadow-md transition hover:scale-[1.01]"
                              loading="lazy"
                            />
                          </article>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center rounded-[26px] border border-dashed border-border/50 bg-secondary/10 px-8 py-16 text-center text-sm text-muted-foreground">
                      <Users className="mb-4 h-10 w-10 text-primary" />
                      <p className="max-w-sm text-[13px] leading-relaxed">No public entries yet. Generate imagery to populate the showcase.</p>
                    </div>
                  )}
                </div>
              ) : null}

              <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-5 pointer-events-none">
                <div className="pointer-events-auto ml-10 w-full max-w-4xl space-y-3">
                  {hasReferencePreview ? (
                    <div className="inline-flex max-w-xs items-center gap-2 rounded-full border border-[#dfe5ff] bg-white/95 px-2.5 py-1.5 text-[10px] text-[#1c2451] shadow-sm">
                      <div className="relative h-7 w-7 overflow-hidden rounded-lg border border-[#dfe5ff] bg-[#f5f7ff]">
                        <img src={referencePreviewUrl as string} alt="Reference preview" className="h-full w-full object-cover" />
                      </div>
                      <span className="min-w-0 truncate text-[10px] font-medium">{referenceFile?.name ?? ''}</span>
                      <button
                        type="button"
                        onClick={clearReference}
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#f4f6ff] text-[#8b96c1] transition hover:bg-[#e4e8ff] hover:text-[#4a6cff]"
                        aria-label="Remove reference"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : null}

                  <div className="relative w-full rounded-3xl border border-[#dfe5ff] bg-white px-6 pb-3.5 pt-3.5 shadow-[0_20px_46px_rgba(74,96,144,0.16)]">
                    <div className="flex items-start gap-2.5">
                      <textarea
                        className="flex-1 resize-none overflow-y-auto bg-transparent px-1 text-[15px] leading-relaxed text-[#1c2451] outline-none placeholder:text-[#94a0c7]"
                        placeholder="Describe an edit..."
                        value={assistInput}
                        onChange={(event) => {
                          setAssistInput(event.target.value)
                          const element = event.currentTarget
                          element.style.height = 'auto'
                          const lineHeight = 18
                          const maxHeight = lineHeight * 5
                          const newHeight = Math.min(element.scrollHeight, maxHeight)
                          element.style.height = `${newHeight}px`
                          element.style.overflowY = element.scrollHeight > maxHeight ? 'auto' : 'hidden'
                        }}
                        rows={1}
                        onKeyDown={(event) => {
                          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'enter') {
                            event.preventDefault()
                            void askAssistant()
                          }
                        }}
                      />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between text-[12px] text-[#6f7ba6]">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => referenceInputRef.current?.click()}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition',
                            chipReference ? 'bg-[#edf1ff] text-[#1c2451] font-semibold' : 'text-[#7f8ab5] hover:text-[#1c2451]'
                          )}
                        >
                          <Upload className="h-4 w-4" /> Reference
                        </button>
                        <button
                          type="button"
                          onClick={() => setChipEnhance((value) => !value)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition',
                            chipEnhance ? 'bg-[#edf1ff] text-[#1c2451] font-semibold' : 'text-[#7f8ab5] hover:text-[#1c2451]'
                          )}
                        >
                          <Sparkles className="h-3 w-3" /> Enhance
                        </button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="inline-flex items-center gap-2.5 rounded-full border border-[#dfe5ff] bg-white/90 px-3.5 py-1.5 text-left text-[12px] font-medium text-[#4a567f] shadow-sm transition hover:border-[#c9d2ff] hover:text-[#1c2451]"
                            >
                              <span
                                className={cn(
                                  'flex items-center justify-center rounded-md border border-[#dfe5ff] bg-gradient-to-br from-[#f4f6ff] via-white to-[#e6edff] shadow-sm',
                                  aspectMeta?.orientation === 'landscape'
                                    ? 'h-4 w-6'
                                    : aspectMeta?.orientation === 'portrait'
                                      ? 'h-6 w-4'
                                      : 'h-5 w-5'
                                )}
                              />
                              <span className="flex flex-col leading-tight">
                                <span className="text-[12px] font-semibold text-[#1c2451]">{aspectMeta?.id ?? aspectRatio}</span>
                                <span className="text-[10px] font-normal text-[#8b96c1]">Ratio</span>
                              </span>
                              <ChevronDown className="h-3.5 w-3.5 text-[#a3add3]" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="start"
                            sideOffset={8}
                            className="w-72 rounded-2xl border border-[#dfe5ff] bg-white/95 p-2 text-[#4b557c] shadow-xl backdrop-blur"
                          >
                            {ASPECT_RATIOS.map((ratio) => (
                              <DropdownMenuItem
                                key={ratio.id}
                                onSelect={() => setAspectRatio(ratio.id)}
                                className={cn(
                                  'group flex items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[11px] outline-none transition',
                                  ratio.id === aspectRatio
                                    ? 'bg-[#edf1ff] text-[#1c2451]'
                                    : 'hover:bg-[#f4f6ff] hover:text-[#1c2451]'
                                )}
                              >
                                <span
                                  className={cn(
                                    'flex items-center justify-center rounded-md border border-[#dfe5ff] bg-gradient-to-br from-[#f4f6ff] via-white to-[#dbe4ff] shadow-sm transition group-hover:from-[#e9edff] group-hover:to-white',
                                    ratio.orientation === 'landscape'
                                      ? 'h-6 w-10'
                                      : ratio.orientation === 'portrait'
                                        ? 'h-10 w-6'
                                        : 'h-7 w-7'
                                  )}
                                />
                                <div className="flex flex-1 flex-col leading-tight">
                                  <span className="text-[13px] font-semibold text-[#1c2451]">{ratio.id}</span>
                                  <span className="text-[11px] font-medium text-[#4a6cff]">{ratio.label}</span>
                                  <span className="text-[10px] text-[#8c96bd]">{ratio.usage}</span>
                                </div>
                                {ratio.id === aspectRatio ? (
                                  <span className="ml-auto inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#4a6cff]/10 text-[#4a6cff]">
                                    <span className="h-2 w-2 rounded-full bg-[#4a6cff]" />
                                  </span>
                                ) : null}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      <div className="ml-auto flex items-center gap-2">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="inline-flex items-center gap-2.5 rounded-full border border-[#dfe5ff] bg-white/90 px-3.5 py-1.5 text-left text-[11px] font-medium text-[#4a567f] shadow-sm transition hover:border-[#c9d2ff] hover:text-[#1c2451]"
                              aria-label="Select model"
                            >
                              <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border border-[#dfe5ff] bg-white text-[10px] font-semibold text-[#4a6cff]">
                                {selectedProvider?.logo ? (
                                  <img src={selectedProvider.logo} alt={selectedProvider.name} className="h-4 w-4 object-contain" />
                                ) : selectedProvider?.icon ? (
                                  <selectedProvider.icon className="h-4 w-4" />
                                ) : (
                                  <Sparkles className="h-4 w-4" />
                                )}
                              </span>
                              <span className="flex flex-col leading-tight text-left">
                                <span className="max-w-[120px] truncate text-[11px] font-semibold text-[#1c2451]">
                                  {selectedModel?.label ?? 'Select model'}
                                </span>
                                <span className="text-[9px] font-normal text-[#8b96c1]">Model</span>
                              </span>
                              <ChevronDown className="h-3 w-3 text-[#a3add3]" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            sideOffset={8}
                            className="w-80 max-h-[360px] overflow-y-auto rounded-2xl border border-[#dfe5ff] bg-white/98 p-2 text-[#4b557c] shadow-xl backdrop-blur"
                          >
                            {MODEL_OPTIONS.map(({ provider, model }) => (
                              <DropdownMenuItem
                                key={`${provider.id}:${model.id}`}
                                onSelect={() => {
                                  setProviderId(provider.id)
                                  setModelId(model.id)
                                }}
                                className={cn(
                                  'flex items-start gap-3 rounded-xl px-2.5 py-2 text-left text-[11px] outline-none transition',
                                  provider.id === providerId && model.id === modelId
                                    ? 'bg-[#edf1ff] text-[#1c2451]'
                                    : 'hover:bg-[#f4f6ff] hover:text-[#1c2451]'
                                )}
                              >
                                <span className="mt-0.5 flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border border-[#dfe5ff] bg-white">
                                  {provider.logo ? (
                                    <img src={provider.logo} alt={provider.name} className="h-4 w-4 object-contain" />
                                  ) : provider.icon ? (
                                    <provider.icon className="h-4 w-4 text-[#4a6cff]" />
                                  ) : (
                                    <Sparkles className="h-4 w-4 text-[#4a6cff]" />
                                  )}
                                </span>
                                <div className="flex flex-1 flex-col leading-tight">
                                  <span className="text-[12px] font-semibold text-[#1c2451]">{model.label}</span>
                                  <span className="text-[10px] text-[#8c96bd]">{provider.name}</span>
                                  {model.description ? (
                                    <span className="mt-0.5 line-clamp-2 text-[10px] text-[#9aa3c7]">{model.description}</span>
                                  ) : null}
                                </div>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>

                        <button
                          type="button"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#dfe5ff] bg-white text-[#1c2451] shadow-sm transition hover:bg-[#f4f6ff]"
                        >
                          <Mic className="h-3.5 w-3.5" />
                        </button>
                        <Button
                          type="button"
                          onClick={() => void generateImages()}
                          disabled={isGenerating || (!prompt.trim() && !assistInput.trim())}
                          className={cn(
                            'flex h-11 w-11 items-center justify-center rounded-full text-base font-semibold text-white shadow-[0_14px_32px_rgba(74,108,255,0.32)] transition',
                            prompt.trim() || assistInput.trim()
                              ? 'bg-[#4a6cff] hover:bg-[#2f3fa0]'
                              : 'bg-[#aeb9e3] cursor-not-allowed'
                          )}
                          title={prompt.trim() || assistInput.trim() ? 'Generate (⌘/Ctrl + Enter)' : 'Enter a prompt first'}
                          aria-label="Generate"
                        >
                          {isGenerating ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-7 w-7" />}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

            </main>
          </div>

          {activeNavTab === 'home' ? (
            <aside
              className="relative shrink-0 border-l border-[#e2e7ff] bg-white text-[#1c2451]"
              style={{ width: rightSidebarOpen ? 420 : 72 }}
            >
              <div className="flex h-full flex-col">
                <div
                  className={cn(
                    'flex items-center justify-between border-b border-[#eef1ff] px-6 py-5',
                    !rightSidebarOpen && 'px-3 justify-center'
                  )}
                >
                  {rightSidebarOpen ? (
                    <h2 className="text-sm font-semibold uppercase tracking-[0.32em] text-[#9aa4d0]">Style library</h2>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setRightSidebarOpen((v) => !v)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#dfe5ff] text-[#4a5bb9] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                    aria-label={rightSidebarOpen ? 'Collapse style library panel' : 'Expand style library panel'}
                  >
                    {rightSidebarOpen ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                  </button>
                </div>

                {rightSidebarOpen ? (
                  <div className="flex-1 overflow-y-auto px-6 pb-32">
                    <div className="mt-6 space-y-6">{renderStyleLibrary()}</div>
                  </div>
                ) : null}
              </div>
            </aside>
          ) : null}
        </div>
      </div>

      {assistOutput && (
        <div className="fixed inset-0 z-[1040] flex items-center justify-center px-4 py-10">
          <div
            className="absolute inset-0 bg-[#0b1126]/40 backdrop-blur-sm"
            aria-hidden="true"
            onClick={() => setAssistOutput('')}
          />
          <div className="relative z-[1050] w-full max-w-3xl rounded-2xl border border-[#dfe5ff] bg-white shadow-[0_30px_80px_rgba(28,44,110,0.28)]">
            <div className="flex items-center justify-between border-b border-[#e4e8ff] px-5 py-3">
              <h2 className="text-sm font-semibold text-[#1c2451]">Assistant suggestion</h2>
              <button
                type="button"
                onClick={() => setAssistOutput('')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#dfe5ff] text-[#4a5bb9] transition hover:border-[#4a6cff] hover:text-[#2f3fa0]"
                aria-label="Close assistant output"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto px-5 py-4 text-sm text-[#1c2451] whitespace-pre-wrap">
              {assistOutput}
            </div>
            <div className="flex justify-end gap-2 border-t border-[#e4e8ff] bg-[#f8f9ff] px-5 py-3">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setPrompt(assistOutput)
                  setAssistOutput('')
                }}
              >
                Replace
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setPrompt((previous: string) => `${previous}${previous ? '\n\n' : ''}${assistOutput}`)
                  setAssistOutput('')
                }}
              >
                Append
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
