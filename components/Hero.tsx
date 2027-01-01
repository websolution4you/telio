"use client";

import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import DemoCallButton from "@/components/DemoCallButton";
import {
  ArrowDownRight,
  CalendarCheck2,
  CarFront,
  Headset,
  Pause,
  PhoneCall,
  Play,
  Stethoscope,
} from "lucide-react";
import { trackEvent } from "@/lib/analytics";

const EQUALIZER_BARS = [
  0.28, 0.45, 0.34, 0.68, 0.85, 0.52, 0.96, 0.62, 0.42, 0.78, 1.0, 0.58,
  0.88, 0.48, 0.72, 0.94, 0.54, 0.66, 0.38, 0.82, 0.46, 0.6, 0.32, 0.44,
];

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function getEventIcon(text: string) {
  const lower = text.toLowerCase();
  if (lower.includes("taxi")) {
    return <CarFront className="h-3.5 w-3.5 text-slate-600" />;
  }
  if (lower.includes("termín") || lower.includes("appointment")) {
    return <Stethoscope className="h-3.5 w-3.5 text-slate-600" />;
  }
  return <CalendarCheck2 className="h-3.5 w-3.5 text-slate-600" />;
}

export default function Hero() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioTrackedRef = useRef(false);
  const [activeEvent, setActiveEvent] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const { lang, t } = useLang();

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveEvent((prev) => (prev + 1) % t.hero.events.length);
    }, 2800);
    return () => clearInterval(interval);
  }, [t.hero.events.length]);

  const toggleAudio = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
      } catch {
        // Ignore playback errors caused by browser autoplay policies
      }
    } else {
      audio.pause();
    }
  };

  const handleSeek = (value: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(value)) return;
    audio.currentTime = value;
    setCurrentTime(value);
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <section className="relative overflow-hidden bg-[#FAFAF8] pt-24 pb-16 sm:pt-32 sm:pb-24 lg:pt-36 lg:pb-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-12 xl:gap-16">
          {/* Left column — Editorial copy & CTAs */}
          <div className="lg:col-span-7">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>{t.hero.badge}</span>
            </div>

            <h1 className="text-[2.5rem] font-bold tracking-[-0.038em] leading-[1.06] text-slate-950 sm:text-6xl lg:text-[4rem]">
              <span>{t.hero.h1a}</span>
              <br />
              <span className="text-slate-500">{t.hero.h1b}</span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              {t.hero.sub}
            </p>

            {/* Primary CTA group */}
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3.5">
              <DemoCallButton
                variant="studio"
                businessType="taxi"
                backendUrl="https://hlasovyasistent-652999054235.europe-west3.run.app"
                customLabel={lang === "sk" ? "Skúšobný hovor" : "Test Call"}
                icon={<PhoneCall className="h-4 w-4" />}
              />
              <a
                href="#how-it-works"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 active:scale-[0.98]"
              >
                <span>{t.hero.cta2}</span>
                <ArrowDownRight className="h-4 w-4 text-slate-500" />
              </a>
            </div>

            <p className="mt-3 text-xs font-medium text-slate-500">
              {lang === "sk"
                ? "Vyskúšajte úplne zadarmo nášho hlasového asistenta Telio"
                : "Try our Telio voice assistant completely for free"}
            </p>

            {/* Subtle partner / grant trust strip */}
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-slate-200/80 pt-6">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                {lang === "sk" ? "Podporené programami" : "Supported by"}
              </span>
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href="https://cartesia.ai/startups"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-lg border border-slate-200/80 bg-white px-3 py-1.5 transition hover:border-slate-300"
                  title="Powered by Cartesia Startups"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/cartesia-startups-logo.png"
                    alt="Cartesia Startups"
                    className="h-4 w-auto object-contain"
                  />
                </a>
                <a
                  href="https://startup.google.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-lg border border-slate-200/80 bg-white px-3 py-1.5 transition hover:border-slate-300"
                  title="Supported by Google for Startups"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/google-for-startups.jpg"
                    alt="Google for Startups"
                    className="h-4 w-auto object-contain"
                  />
                </a>
              </div>
            </div>
          </div>

          {/* Right column — Studio Voice Console */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.14)] sm:p-6">
              {/* Card header */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50 text-slate-900">
                    <Headset className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-950">
                      {lang === "sk" ? "Ukážka hovoru s Teliom" : "Sample call with Telio"}
                    </div>
                    <div className="text-xs text-slate-500">
                      {lang === "sk" ? "Reálna nahrávka hlasového asistenta" : "Real voice assistant recording"}
                    </div>
                  </div>
                </div>
                <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>{t.hero.live}</span>
                </div>
              </div>

              {/* Hidden native audio element driving custom UI */}
              <audio
                ref={audioRef}
                preload="metadata"
                src="/audio/telio-ukazka-hovoru.mp3"
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
                onPlay={() => {
                  setIsPlaying(true);
                  if (!audioTrackedRef.current) {
                    trackEvent("play_audio_demo", { audio_name: "telio_sample_call" });
                    audioTrackedRef.current = true;
                  }
                }}
                onPause={() => setIsPlaying(false)}
                onEnded={() => {
                  setIsPlaying(false);
                  setCurrentTime(0);
                }}
              />

              {/* Custom audio player */}
              <div className="mt-5 rounded-xl border border-slate-200/80 bg-[#FAFAF8] p-4">
                <div className="flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => void toggleAudio()}
                    aria-label={isPlaying ? (lang === "sk" ? "Pozastaviť ukážku" : "Pause sample") : (lang === "sk" ? "Prehrať ukážku" : "Play sample")}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-950 text-white shadow-xs transition hover:bg-slate-800 active:scale-95 cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="ml-0.5 h-4 w-4 fill-current" />
                    )}
                  </button>

                  {/* Minimal equalizer bars */}
                  <div className="flex h-11 flex-1 items-center gap-[3px] overflow-hidden" aria-hidden="true">
                    {EQUALIZER_BARS.map((heightFactor, index) => {
                      const barProgress = index / EQUALIZER_BARS.length;
                      const isPassed = duration > 0 && barProgress <= progressRatio;
                      return (
                        <span
                          key={index}
                          className={`flex-1 rounded-full transition-all duration-300 ${
                            isPassed ? "bg-slate-950" : "bg-slate-300"
                          }`}
                          style={{
                            height: `${Math.round(heightFactor * 100)}%`,
                            opacity: isPlaying ? (isPassed ? 1 : 0.65) : isPassed ? 0.95 : 0.55,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Scrubbable progress range + timestamps */}
                <div className="mt-3 flex items-center gap-3">
                  <span className="w-9 text-[11px] font-medium tabular-nums text-slate-500">
                    {formatAudioTime(currentTime)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={duration > 0 ? duration : 1}
                    step={0.1}
                    value={Math.min(currentTime, duration > 0 ? duration : 1)}
                    onChange={(e) => handleSeek(Number(e.target.value))}
                    aria-label={lang === "sk" ? "Posunúť prehrávanie" : "Seek playback"}
                    className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-slate-200 accent-slate-950"
                  />
                  <span className="w-9 text-right text-[11px] font-medium tabular-nums text-slate-500">
                    {formatAudioTime(duration)}
                  </span>
                </div>
              </div>

              {/* Live activity log */}
              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                  {lang === "sk" ? "Aktivita v reálnom čase" : "Live activity feed"}
                </div>
                <div className="space-y-1.5">
                  {t.hero.events.map((ev, index) => {
                    const isActive = index === activeEvent;
                    return (
                      <div
                        key={`${ev.text}-${index}`}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-all duration-300 ${
                          isActive
                            ? "border-slate-300 bg-[#FAFAF8] shadow-2xs"
                            : "border-transparent bg-transparent"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                              isActive
                                ? "border-slate-200 bg-white"
                                : "border-slate-100 bg-slate-50"
                            }`}
                          >
                            {getEventIcon(ev.text)}
                          </span>
                          <span
                            className={`truncate text-xs sm:text-[13px] ${
                              isActive
                                ? "font-semibold text-slate-950"
                                : "font-medium text-slate-600"
                            }`}
                          >
                            {ev.text}
                          </span>
                        </div>
                        <span className="shrink-0 text-[11px] tabular-nums text-slate-400">
                          {ev.time}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
