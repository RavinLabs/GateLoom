import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface DemoChapter {
  id: string;
  label: string;
  caption: string;
  time: number;
}

const CHAPTERS: DemoChapter[] = [
  {
    id: 'overview',
    label: 'Overview',
    caption: 'Real zero-clone scan of RavinLabs/GateLoom (36 files, 25 findings, SHA-256 chain valid)',
    time: 2.7,
  },
  {
    id: 'composer-setup',
    label: 'Composer · Full Access',
    caption: 'Switch to Full access mode and inspect all 47 live agent tools',
    time: 5.5,
  },
  {
    id: 'prompt-triage',
    label: 'Prompt 1 · Triage',
    caption: 'Live OpenUI Lang KPIs, SeverityBar, BarChart & CI/CD findings triage',
    time: 13.0,
  },
  {
    id: 'prompt-tarball',
    label: 'Prompt 2 · Tarball',
    caption: 'Live in-memory inspect_tarball scan of chalk for scripts & obfuscation',
    time: 85.4,
  },
  {
    id: 'prompt-runtime',
    label: 'Prompt 3 · Runtime',
    caption: 'Live SSRF-safe runtime header probe on https://owasp.org',
    time: 116.0,
  },
  {
    id: 'trajectory',
    label: 'Trajectory & Trace',
    caption: 'Inspect live tool execution trajectory and SHA-256 trace inside Composer',
    time: 142.2,
  },
];

const FALLBACK_DURATION = 142.2;
const SPEEDS = [1, 1.25, 1.5, 2, 2.5, 3] as const;
const DEFAULT_SPEED_INDEX = 3; // 2x default

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function InteractiveProductDemo() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(FALLBACK_DURATION);
  const [speedIndex, setSpeedIndex] = useState(DEFAULT_SPEED_INDEX);

  const activeChapterIndex = useMemo(() => {
    let idx = 0;
    for (let i = 0; i < CHAPTERS.length; i += 1) {
      if (currentTime + 0.25 >= CHAPTERS[i].time) {
        idx = i;
      }
    }
    return idx;
  }, [currentTime]);

  const activeChapter = CHAPTERS[activeChapterIndex];
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleLoaded = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        setDuration(video.duration);
      }
      video.playbackRate = SPEEDS[speedIndex];
    };
    const handleTime = () => setCurrentTime(video.currentTime);
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);

    video.addEventListener('loadedmetadata', handleLoaded);
    video.addEventListener('timeupdate', handleTime);
    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);

    return () => {
      video.removeEventListener('loadedmetadata', handleLoaded);
      video.removeEventListener('timeupdate', handleTime);
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
    };
  }, []);

  // Auto-play silently when visible (respects reduced motion)
  useEffect(() => {
    const video = videoRef.current;
    const el = containerRef.current;
    if (!video || !el) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            video.play().catch(() => {});
          } else {
            video.pause();
          }
        }
      },
      { threshold: 0.35 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.playbackRate = SPEEDS[speedIndex];
    }
  }, [speedIndex]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const seekTo = (time: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(duration, time));
    setCurrentTime(video.currentTime);
    if (video.paused) {
      video.play().catch(() => {});
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const next = !isMuted;
    video.muted = next;
    setIsMuted(next);
  };

  const cycleSpeed = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextIndex = (speedIndex + 1) % SPEEDS.length;
    setSpeedIndex(nextIndex);
    video.playbackRate = SPEEDS[nextIndex];
  };

  const handleRestart = () => {
    seekTo(0);
  };

  const handleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * duration);
  };

  return (
    <section id="demo" className="section-band pt-6 sm:pt-10">
      <div className="container-site">
        <div className="section-header">
          <span className="kicker">Real recorded walkthrough</span>
          <h2>Watch GateLoom scan a real repository, live.</h2>
          <p>
            Captured directly from the running app scanning{' '}
            <span className="font-mono text-text">RavinLabs/GateLoom</span>{' '}
            (36 files, 25 findings) — jump to any chapter below.
          </p>
        </div>

        <div
          ref={containerRef}
          className="overflow-hidden rounded-2xl border border-border/80 bg-[#070b14] shadow-2xl shadow-black/50"
        >
          {/* Window chrome */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0b1020] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
              <span className="ml-2 font-mono text-xs text-slate-400">
                gateloom.averqel.com/app · RavinLabs/GateLoom
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Real app recording · {formatTime(duration)}
              </span>
            </div>
          </div>

          {/* Video surface */}
          <div className="relative aspect-video w-full bg-black">
            <video
              ref={videoRef}
              src="/media/demo.webm?v=8"
              poster="/media/demo-poster.jpg?v=8"
              muted={isMuted}
              loop
              playsInline
              preload="metadata"
              onClick={togglePlay}
              className="h-full w-full cursor-pointer object-cover"
            >
              Your browser does not support HTML5 WebM video playback.
            </video>

            {/* Center play button when paused */}
            {!isPlaying && (
              <button
                type="button"
                onClick={togglePlay}
                aria-label="Play product demo video"
                className="group absolute inset-0 flex items-center justify-center bg-black/35 transition hover:bg-black/25"
              >
                <span className="grid h-16 w-16 place-items-center rounded-full border border-sky-300/50 bg-sky-500/90 text-slate-950 shadow-xl shadow-sky-500/30 transition group-hover:scale-105">
                  <Play size={26} className="ml-1 fill-slate-950" />
                </span>
              </button>
            )}
          </div>

          {/* Scrubber + chapter ticks */}
          <div className="border-t border-white/10 bg-[#0b1020] px-4 pt-3 pb-3.5">
            <div
              role="slider"
              aria-label="Video timeline"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(currentTime)}
              tabIndex={0}
              onClick={handleScrub}
              className="group relative h-2 w-full cursor-pointer rounded-full bg-white/10"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-[width] duration-150"
                style={{ width: `${progressPct}%` }}
              />
              {CHAPTERS.map((ch) => {
                const left = duration > 0 ? (ch.time / duration) * 100 : 0;
                return (
                  <span
                    key={ch.id}
                    title={`${ch.label} (${formatTime(ch.time)})`}
                    className="pointer-events-none absolute top-1/2 h-2.5 w-0.5 -translate-y-1/2 bg-white/50"
                    style={{ left: `${left}%` }}
                  />
                );
              })}
            </div>

            {/* Transport bar */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause video' : 'Play video'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-100 transition hover:bg-white/10"
                >
                  {isPlaying ? <Pause size={15} /> : <Play size={15} className="ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  aria-label="Restart video"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white"
                >
                  {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                </button>
                <span className="ml-1 font-mono text-xs text-slate-400">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              </div>

              <div className="hidden min-w-0 flex-1 truncate px-2 text-center text-xs text-slate-300 md:block">
                <span className="font-semibold text-sky-300">{activeChapter.label}:</span>{' '}
                {activeChapter.caption}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cycleSpeed}
                  className="inline-flex h-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 px-2.5 font-mono text-xs text-slate-200 transition hover:bg-white/10"
                >
                  {SPEEDS[speedIndex]}×
                </button>
                <button
                  type="button"
                  onClick={handleFullscreen}
                  aria-label="Toggle fullscreen"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white"
                >
                  <Maximize2 size={14} />
                </button>
              </div>
            </div>

            {/* Clickable chapter pills */}
            <div className="mt-3 flex flex-wrap gap-2">
              {CHAPTERS.map((ch, idx) => {
                const active = idx === activeChapterIndex;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => seekTo(ch.time)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                        : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-slate-200'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-75">
                      {formatTime(ch.time)}
                    </span>
                    <span>{ch.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
