import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

function normalizeToUrl(input: string): URL {
  const trimmed = input.trim()
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  return new URL(withScheme)
}

// Basic YouTube URL validator used on the homepage (and for building embeds)
export function validateYouTubeUrl(url: string): boolean {
  try {
    const parsed = normalizeToUrl(url)
    const host = parsed.hostname.toLowerCase()

    const isYouTubeHost =
      host === "youtu.be" ||
      host.endsWith(".youtu.be") ||
      host === "youtube.com" ||
      host.endsWith(".youtube.com")

    if (!isYouTubeHost) return false

    // For youtube.com URLs, accept /watch?v=, /shorts/:id, /live/:id
    if (host === "youtube.com" || host.endsWith(".youtube.com")) {
      const pathParts = parsed.pathname.split("/").filter(Boolean)

      if (pathParts[0] === "shorts" && typeof pathParts[1] === "string" && pathParts[1].length > 0) {
        return true
      }

      if (pathParts[0] === "live" && typeof pathParts[1] === "string" && pathParts[1].length > 0) {
        return true
      }

      const v = parsed.searchParams.get("v")
      return typeof v === "string" && v.length > 0
    }

    // For youtu.be short links, ensure there is a path segment
    if (host === "youtu.be" || host.endsWith(".youtu.be")) {
      return parsed.pathname.length > 1
    }

    return false
  } catch {
    return false
  }
}

// More general "video URL" validator: accepts links from common platforms
// like YouTube, TikTok, Instagram, X/Twitter, Twitch, Snapchat, etc.
export function validateVideoUrl(url: string): boolean {
  try {
    const parsed = normalizeToUrl(url)
    const host = parsed.hostname.toLowerCase()

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false

    const knownVideoHosts = [
      "youtube.com",
      "youtu.be",
      "tiktok.com",
      "instagram.com",
      "ig.me",
      "twitter.com",
      "x.com",
      "twitch.tv",
      "snapchat.com"
    ]

    const matchesKnownHost = knownVideoHosts.some((h) => host === h || host.endsWith(`.${h}`))

    // For now we just require a known host and some non-trivial path/query
    if (!matchesKnownHost) return false

    if (host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtu.be" || host.endsWith(".youtu.be")) {
      return validateYouTubeUrl(parsed.toString())
    }

    const hasPath = parsed.pathname.length > 1
    const hasQuery = parsed.search.length > 1

    return hasPath || hasQuery
  } catch {
    return false
  }
}
