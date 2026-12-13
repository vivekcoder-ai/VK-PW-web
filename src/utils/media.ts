import type { Chapter, ChapterVideoPart } from '../types';

const YT_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const YT_PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,64}$/;

/**
 * Extracts an 11-character YouTube video ID from standard YouTube URLs or raw IDs.
 */
export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  if (YT_VIDEO_ID_RE.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      if (id && YT_VIDEO_ID_RE.test(id)) return id;
    }

    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      const vParam = url.searchParams.get('v');
      if (vParam && YT_VIDEO_ID_RE.test(vParam)) return vParam;

      const segments = url.pathname.split('/').filter(Boolean);
      const markerIdx = segments.findIndex((seg) =>
        ['embed', 'shorts', 'live', 'v'].includes(seg.toLowerCase())
      );
      if (markerIdx >= 0 && segments[markerIdx + 1]) {
        const candidate = segments[markerIdx + 1];
        if (YT_VIDEO_ID_RE.test(candidate)) return candidate;
      }
    }
  } catch {
    const match = trimmed.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
    if (match?.[1] && YT_VIDEO_ID_RE.test(match[1])) return match[1];
  }

  return null;
}

/**
 * Extracts a validated YouTube Playlist ID (`list=...`) from a YouTube URL or raw ID.
 */
export function extractYouTubePlaylistId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  if (
    YT_PLAYLIST_ID_RE.test(trimmed) &&
    !trimmed.includes('.') &&
    !trimmed.includes('/') &&
    (trimmed.startsWith('PL') ||
      trimmed.startsWith('UU') ||
      trimmed.startsWith('OL') ||
      trimmed.startsWith('RD') ||
      trimmed.startsWith('FL') ||
      trimmed.length >= 16)
  ) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (host.endsWith('youtube.com') || host === 'youtu.be' || host.endsWith('youtube-nocookie.com')) {
      const listParam = url.searchParams.get('list');
      if (listParam && YT_PLAYLIST_ID_RE.test(listParam)) {
        return listParam;
      }
    }
  } catch {
    const match = trimmed.match(/[?&]list=([a-zA-Z0-9_-]{10,64})/);
    if (match?.[1] && YT_PLAYLIST_ID_RE.test(match[1])) {
      return match[1];
    }
  }

  return null;
}

/**
 * Returns the ordered array of verified YouTube videos attached to a chapter
 * (supports multi-part `chapter.videos` and falls back to legacy `chapter.youtubeUrl`).
 */
export function getChapterVideos(chapter: Pick<Chapter, 'title' | 'youtubeUrl' | 'videos'>): ChapterVideoPart[] {
  if (Array.isArray(chapter.videos) && chapter.videos.length > 0) {
    const valid = chapter.videos
      .filter((v) => v && typeof v.videoId === 'string' && YT_VIDEO_ID_RE.test(v.videoId.trim()))
      .map((v, idx) => ({
        videoId: v.videoId.trim(),
        title: (v.title || chapter.title || `Part ${idx + 1}`).trim(),
        label: (v.label || `Part ${idx + 1}`).trim(),
      }));
    if (valid.length > 0) return valid;
  }

  const singleId = extractYouTubeVideoId(chapter.youtubeUrl || '');
  if (singleId) {
    return [
      {
        videoId: singleId,
        title: chapter.title || 'Lecture Video',
        label: 'Part 1',
      },
    ];
  }

  return [];
}

/**
 * Builds an embeddable YouTube URL for a verified 11-character Video ID.
 */
export function buildYouTubeEmbedUrlForId(videoId: string): string {
  const clean = (videoId || '').trim();
  if (!YT_VIDEO_ID_RE.test(clean)) return '';
  return `https://www.youtube.com/embed/${clean}?rel=0&modestbranding=1`;
}

/**
 * Builds the external YouTube Search URL for missing videos: "DAV Class 7 [Subject] [Chapter]".
 */
export function buildYouTubeSearchLink(subjectName: string, chapterTitle: string): string {
  const query = `DAV Class 7 ${subjectName} ${chapterTitle}`.trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

/**
 * Parses one or more YouTube URLs / IDs (newline- or comma-separated) into ordered ChapterVideoPart[].
 */
export function parseManualVideoInputs(
  rawInput: string,
  chapterTitle: string,
  existingVideos: ChapterVideoPart[] = []
): ChapterVideoPart[] {
  const tokens = rawInput
    .split(/[\n,\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const seen = new Set(existingVideos.map((v) => v.videoId));
  const merged: ChapterVideoPart[] = [...existingVideos];

  for (const token of tokens) {
    const id = extractYouTubeVideoId(token);
    if (id && !seen.has(id)) {
      seen.add(id);
      const partNum = merged.length + 1;
      merged.push({
        videoId: id,
        title: `${chapterTitle} — Part ${partNum}`,
        label: `Part ${partNum}`,
      });
    }
  }

  return merged;
}

/**
 * Converts Google Drive share links into direct playable HTML5 audio URLs,
 * or returns direct http(s) audio links untouched. Rejects unsafe URL schemes.
 */
export function resolveAudioStreamUrl(input: string): {
  streamUrl: string | null;
  sourceType: 'drive' | 'direct' | 'none';
  fileId?: string;
} {
  const trimmed = (input || '').trim();
  if (!trimmed) return { streamUrl: null, sourceType: 'none' };

  // Match drive.google.com/file/d/FILE_ID/view or /preview or /edit
  const fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileMatch?.[1]) {
    const fileId = fileMatch[1];
    return {
      streamUrl: `https://docs.google.com/uc?export=download&id=${fileId}`,
      sourceType: 'drive',
      fileId,
    };
  }

  // Match drive.google.com/open?id=FILE_ID or docs.google.com/uc?id=FILE_ID
  const idMatch = trimmed.match(/(?:drive|docs)\.google\.com\/.*[?&]id=([a-zA-Z0-9_-]+)/i);
  if (idMatch?.[1]) {
    const fileId = idMatch[1];
    return {
      streamUrl: `https://docs.google.com/uc?export=download&id=${fileId}`,
      sourceType: 'drive',
      fileId,
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return { streamUrl: parsed.toString(), sourceType: 'direct' };
    }
  } catch {
    // invalid URL
  }

  return { streamUrl: null, sourceType: 'none' };
}

export function formatFileSizeBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
