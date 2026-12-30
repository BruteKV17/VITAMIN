export type YouTubeUrlFormat = 'watch' | 'short_url' | 'shorts' | 'embed' | 'live';

export interface ParsedYouTubeUrl {
  valid: true;
  videoId: string;
  canonicalUrl: string;
  format: YouTubeUrlFormat;
}

export interface InvalidYouTubeUrl {
  valid: false;
  error: string;
}

export type YouTubeUrlValidationResult = ParsedYouTubeUrl | InvalidYouTubeUrl;

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

/**
 * Validates and normalizes standard YouTube video URLs.
 * Supports:
 * - youtube.com/watch?v=<id>
 * - youtu.be/<id>
 * - youtube.com/shorts/<id>
 * - youtube.com/embed/<id>
 * - youtube.com/live/<id>
 * - Mobile YouTube URLs (m.youtube.com)
 *
 * Note: URL validity does NOT imply caption or transcript availability.
 */
export const parseYouTubeUrl = (rawInput: string): YouTubeUrlValidationResult => {
  const input = rawInput.trim();
  if (!input) {
    return { valid: false, error: 'Please enter a YouTube video URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return {
      valid: false,
      error: 'Please enter a complete URL starting with https:// (for example, https://www.youtube.com/watch?v=...).',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only http:// and https:// YouTube URLs are supported.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  const pathParts = parsed.pathname.split('/').filter(Boolean);

  let videoId: string | null = null;
  let format: YouTubeUrlFormat | null = null;

  if (host === 'youtu.be') {
    videoId = pathParts[0] ?? null;
    format = 'short_url';
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v');
      format = 'watch';
    } else if (pathParts[0] === 'shorts' && pathParts[1]) {
      videoId = pathParts[1];
      format = 'shorts';
    } else if (pathParts[0] === 'embed' && pathParts[1]) {
      videoId = pathParts[1];
      format = 'embed';
    } else if (pathParts[0] === 'live' && pathParts[1]) {
      videoId = pathParts[1];
      format = 'live';
    } else if (parsed.pathname === '/playlist' && parsed.searchParams.get('list')) {
      return {
        valid: false,
        error:
          'Playlist-only URLs are not yet supported. Please paste a specific video URL (watch, youtu.be, shorts, embed, or live).',
      };
    }
  } else {
    return {
      valid: false,
      error: 'This does not appear to be a YouTube link. Use youtube.com or youtu.be.',
    };
  }

  if (!videoId || !VIDEO_ID_REGEX.test(videoId) || !format) {
    return {
      valid: false,
      error: 'Could not extract a valid 11-character YouTube video ID from this URL.',
    };
  }

  return {
    valid: true,
    videoId,
    canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
    format,
  };
};

import type { YouTubeVideoMetadata } from '@/types/course';

export const getYouTubeThumbnailUrl = (
  videoId: string,
  quality: 'maxresdefault' | 'sddefault' | 'hqdefault' | 'mqdefault' = 'hqdefault',
): string => {
  if (!videoId || !VIDEO_ID_REGEX.test(videoId)) return '';
  return `https://img.youtube.com/vi/${videoId}/${quality}.jpg`;
};

export const formatTimestamp = (totalSeconds?: number): string => {
  if (totalSeconds === undefined || totalSeconds === null || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '';
  }
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

/**
 * Fetches publicly permitted YouTube video metadata (title, channel/author, thumbnail)
 * via YouTube's official oEmbed endpoint. Requires no API key and does not scrape pages.
 * Returns null gracefully if unavailable or timed out.
 */
export const fetchYouTubeVideoMetadata = async (
  canonicalUrl: string,
  timeoutMs = 6000,
): Promise<YouTubeVideoMetadata | null> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
    const response = await fetch(endpoint, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      title?: unknown;
      author_name?: unknown;
      thumbnail_url?: unknown;
    };
    if (typeof data.title !== 'string' || !data.title.trim()) return null;
    return {
      title: data.title.trim(),
      ...(typeof data.author_name === 'string' && data.author_name.trim()
        ? { authorName: data.author_name.trim() }
        : {}),
      ...(typeof data.thumbnail_url === 'string' && data.thumbnail_url.trim()
        ? { thumbnailUrl: data.thumbnail_url.trim() }
        : {}),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};
