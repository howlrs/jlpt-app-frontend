"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PauseIcon, PlayIcon, ReplayIcon } from "@/components/icons";

const RATES = [1, 0.8, 1.2] as const;
const RATE_KEY = "jlpt:audio-rate";

// The playback speed is remembered across questions and visits.
const rateListeners = new Set<() => void>();
let memoryRate = 1;

function savedRate(): number {
  try {
    const value = Number(window.localStorage.getItem(RATE_KEY));
    return (RATES as readonly number[]).includes(value) ? value : memoryRate;
  } catch {
    return memoryRate;
  }
}

function saveRate(value: number) {
  memoryRate = value;
  try {
    window.localStorage.setItem(RATE_KEY, String(value));
  } catch {
    // Kept in memory for this visit only.
  }
  rateListeners.forEach((listener) => listener());
}

function subscribeRate(listener: () => void) {
  rateListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    rateListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * Plays the recorded audio of a listening or utterance question. The file is made once,
 * ahead of time, and served from storage; nothing is synthesized in the browser.
 * The parent remounts this per question (key), which stops the previous audio.
 */
export default function ListeningAudio({ src, toggleRef }: { src: string; toggleRef?: React.RefObject<(() => void) | null> }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const rate = useSyncExternalStore(subscribeRate, savedRate, () => 1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
  }, [rate]);

  // Leaving the question stops its audio.
  useEffect(() => {
    const audio = audioRef.current;
    return () => audio?.pause();
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      setFailed(false);
      audio.playbackRate = rate;
      audio.play().catch(() => setFailed(true));
    } else {
      audio.pause();
    }
  };

  // Let the quiz's keyboard handler start and stop playback.
  useEffect(() => {
    if (!toggleRef) return;
    toggleRef.current = toggle;
    return () => {
      toggleRef.current = null;
    };
  });

  const restart = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    if (audio.paused) toggle();
  };

  const nextRate = () => {
    saveRate(RATES[(RATES.indexOf(rate as (typeof RATES)[number]) + 1) % RATES.length]);
  };

  const progress = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;

  return (
    <div className="mb-4 rounded-2xl border-2 border-ink bg-sky/15 p-3">
      <audio
        ref={audioRef}
        src={src}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
        onError={() => {
          setPlaying(false);
          setFailed(true);
        }}
      />
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "音声を止める" : "音声を聞く"}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-sun text-xl shadow-pop-sm active:translate-y-0.5 active:shadow-none"
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">
            {playing ? "再生中" : time > 0 ? "一時停止" : "音声を聞く"}
            <span className="ml-2 hidden text-xs font-normal text-ink-soft sm:inline">P キーでも再生・停止</span>
          </p>
          <div className="mt-1 h-2 overflow-hidden rounded-full border-2 border-ink bg-card" aria-hidden="true">
            <div className="h-full bg-sky" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-0.5 text-xs tabular-nums text-ink-soft">
            {clock(time)} / {duration > 0 ? clock(duration) : "--:--"}
          </p>
        </div>
        <button
          type="button"
          onClick={restart}
          aria-label="はじめから聞く"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card text-lg"
        >
          <ReplayIcon />
        </button>
        <button
          type="button"
          onClick={nextRate}
          aria-label={`再生速度 ${rate}倍（押すと切り替え）`}
          className="h-10 shrink-0 rounded-full border-2 border-ink bg-card px-3 text-sm font-bold tabular-nums"
        >
          {rate}x
        </button>
      </div>
      {failed && (
        <p className="mt-2 text-xs font-bold text-berry" role="alert">
          音声を再生できませんでした。下の文を読んで答えてください。
        </p>
      )}
    </div>
  );
}
