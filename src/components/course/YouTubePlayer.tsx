import * as React from 'react';
import { ExternalLink, AlertCircle, Play } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface YouTubePlayerHandle {
  seekTo: (seconds: number, autoPlay?: boolean) => void;
  play: () => void;
  pause: () => void;
  getCurrentTime: () => number;
}

export interface YouTubePlayerProps {
  videoId: string;
  title?: string;
  sourceUrl?: string;
  onTimeUpdate?: (seconds: number) => void;
  onReady?: () => void;
  onStateChange?: (state: 'unstarted' | 'ended' | 'playing' | 'paused' | 'buffering' | 'cued') => void;
  className?: string;
}

// Minimal global type declarations for the official YouTube IFrame Player API.
interface YTPlayerInstance {
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  getCurrentTime: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YTNamespace> | null = null;

const loadYouTubeIframeApi = (): Promise<YTNamespace> => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube API requires a browser environment.'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiLoadPromise) {
    return apiLoadPromise;
  }

  apiLoadPromise = new Promise<YTNamespace>((resolve, reject) => {
    const previousCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previousCallback?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API loaded without Player constructor.'));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        apiLoadPromise = null;
        reject(new Error('Failed to load the YouTube player script.'));
      };
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
};

const mapErrorCodeToMessage = (code: number): string => {
  switch (code) {
    case 101:
    case 150:
      return 'The video owner has disabled embedded playback for this video.';
    case 100:
      return 'This video was removed or marked private on YouTube.';
    case 2:
      return 'The video ID appears to be invalid.';
    case 5:
      return 'This video cannot be played in the embedded HTML5 player.';
    default:
      return 'Unable to play this video inside Vitamin right now.';
  }
};

export const YouTubePlayer = React.forwardRef<YouTubePlayerHandle, YouTubePlayerProps>(
  ({ videoId, title, sourceUrl, onTimeUpdate, onReady, onStateChange, className }, ref) => {
    const containerRef = React.useRef<HTMLDivElement>(null);
    const playerRef = React.useRef<YTPlayerInstance | null>(null);
    const pollTimerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
    const pendingSeekRef = React.useRef<{ seconds: number; autoPlay: boolean } | null>(null);

    const onTimeUpdateRef = React.useRef(onTimeUpdate);
    const onReadyRef = React.useRef(onReady);
    const onStateChangeRef = React.useRef(onStateChange);

    React.useEffect(() => {
      onTimeUpdateRef.current = onTimeUpdate;
      onReadyRef.current = onReady;
      onStateChangeRef.current = onStateChange;
    }, [onTimeUpdate, onReady, onStateChange]);

    const [ready, setReady] = React.useState(false);
    const [embedError, setEmbedError] = React.useState<string | null>(null);

    const stopPolling = React.useCallback(() => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    }, []);

    const startPolling = React.useCallback(() => {
      stopPolling();
      pollTimerRef.current = setInterval(() => {
        const player = playerRef.current;
        if (!player) return;
        try {
          const current = player.getCurrentTime();
          if (Number.isFinite(current) && current >= 0) {
            onTimeUpdateRef.current?.(current);
          }
        } catch {
          // Ignore transient player readiness errors
        }
      }, 500);
    }, [stopPolling]);

    React.useImperativeHandle(
      ref,
      () => ({
        seekTo: (seconds: number, autoPlay = true) => {
          if (!Number.isFinite(seconds) || seconds < 0) return;
          const player = playerRef.current;
          if (!player || !ready) {
            pendingSeekRef.current = { seconds, autoPlay };
            return;
          }
          try {
            player.seekTo(seconds, true);
            onTimeUpdateRef.current?.(seconds);
            if (autoPlay) {
              player.playVideo();
            }
          } catch {
            pendingSeekRef.current = { seconds, autoPlay };
          }
        },
        play: () => {
          try {
            playerRef.current?.playVideo();
          } catch {
            // no-op
          }
        },
        pause: () => {
          try {
            playerRef.current?.pauseVideo();
          } catch {
            // no-op
          }
        },
        getCurrentTime: () => {
          try {
            const t = playerRef.current?.getCurrentTime() ?? 0;
            return Number.isFinite(t) ? t : 0;
          } catch {
            return 0;
          }
        },
      }),
      [ready],
    );

    // Initialize exactly once per videoId; never recreated on tab or chapter changes.
    React.useEffect(() => {
      let cancelled = false;
      setEmbedError(null);
      setReady(false);

      if (!videoId) {
        setEmbedError('No YouTube video ID is associated with this course.');
        return;
      }

      const mount = containerRef.current;
      if (!mount) return;

      // Create a fresh child node so React does not lose track of its own container when YT replaces the node with an iframe.
      mount.innerHTML = '';
      const playerNode = document.createElement('div');
      playerNode.className = 'w-full h-full';
      mount.appendChild(playerNode);

      loadYouTubeIframeApi()
        .then((YT) => {
          if (cancelled || !mount.contains(playerNode)) return;

          const player = new YT.Player(playerNode, {
            videoId,
            playerVars: {
              rel: 0,
              modestbranding: 1,
              playsinline: 1,
              fs: 1,
              origin: window.location.origin,
            },
            events: {
              onReady: () => {
                if (cancelled) return;
                setReady(true);
                onReadyRef.current?.();
                if (pendingSeekRef.current) {
                  const { seconds, autoPlay } = pendingSeekRef.current;
                  pendingSeekRef.current = null;
                  player.seekTo(seconds, true);
                  if (autoPlay) player.playVideo();
                }
              },
              onStateChange: (event) => {
                if (cancelled) return;
                const state = event.data;
                if (state === YT.PlayerState.PLAYING) {
                  startPolling();
                  onStateChangeRef.current?.('playing');
                } else {
                  stopPolling();
                  if (state === YT.PlayerState.PAUSED) {
                    const current = player.getCurrentTime();
                    if (Number.isFinite(current)) onTimeUpdateRef.current?.(current);
                    onStateChangeRef.current?.('paused');
                  } else if (state === YT.PlayerState.ENDED) {
                    onStateChangeRef.current?.('ended');
                  } else if (state === YT.PlayerState.BUFFERING) {
                    onStateChangeRef.current?.('buffering');
                  } else if (state === YT.PlayerState.CUED) {
                    onStateChangeRef.current?.('cued');
                  } else {
                    onStateChangeRef.current?.('unstarted');
                  }
                }
              },
              onError: (event) => {
                if (cancelled) return;
                stopPolling();
                setEmbedError(mapErrorCodeToMessage(event.data));
              },
            },
          });

          playerRef.current = player;
        })
        .catch(() => {
          if (!cancelled) {
            setEmbedError('Could not load the YouTube player. Check your connection or ad blocker.');
          }
        });

      return () => {
        cancelled = true;
        stopPolling();
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // Ignore teardown errors
          }
          playerRef.current = null;
        }
        mount.innerHTML = '';
      };
    }, [videoId, startPolling, stopPolling]);

    const externalHref = sourceUrl || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '');

    return (
      <div
        className={cn(
          'relative w-full aspect-video rounded-card overflow-hidden border border-border bg-ink-black',
          className,
        )}
      >
        {/* Player mount point stays mounted so tab switches never interrupt playback */}
        <div
          ref={containerRef}
          className={cn(
            'w-full h-full [&_iframe]:w-full [&_iframe]:h-full [&_iframe]:border-0',
            embedError && 'hidden',
          )}
          aria-label={title ? `Video player: ${title}` : 'Embedded YouTube video player'}
        />

        {!ready && !embedError && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink-black/90 text-paper-white-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-highlighter-yellow/20 text-highlighter-yellow">
              <Play className="h-5 w-5 ml-0.5" strokeWidth={1.75} />
            </div>
            <span className="text-[13px] text-paper-white-2/75">Loading video player…</span>
          </div>
        )}

        {embedError && (
          <div
            role="alert"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-paper-white-5 px-6 text-center"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-control bg-paper-white border border-border text-ink-black-3">
              <AlertCircle className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div className="max-w-sm space-y-1">
              <p className="text-[15px] font-medium text-ink-black">
                Playback unavailable inside Vitamin
              </p>
              <p className="text-[13px] leading-relaxed text-ink-black-3">{embedError}</p>
            </div>
            {externalHref && (
              <a
                href={externalHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-control bg-highlighter-yellow border border-ink-black-4/25 px-4 text-[13px] font-medium text-ink-black hover:bg-primary-accent-hover transition-colors"
              >
                Watch on YouTube
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}
      </div>
    );
  },
);

YouTubePlayer.displayName = 'YouTubePlayer';
