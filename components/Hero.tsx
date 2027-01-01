"use client";

import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import DemoCallButton from "@/components/DemoCallButton";
import { Headset, Pause, Phone, Play } from "lucide-react";
import { trackEvent } from "@/lib/analytics";

const WAVEFORM_BARS = [
  34, 58, 44, 82, 96, 62, 88, 48, 74, 94, 54, 78, 42, 68,
  86, 58, 38, 76, 52, 90, 64, 46, 72, 84, 50, 66, 40, 56,
];

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export default function Hero() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioTrackedRef = useRef(false);
  const [activeEvent, setActiveEvent] = useState(0);
  const [visible, setVisible] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(53);

  const { lang, t } = useLang();

  useEffect(() => {
    const frame = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(frame);
  }, []);


  useEffect(() => {
    const interval = setInterval(() => {
      setActiveEvent((prev) => (prev + 1) % t.hero.events.length);
    }, 2800);
    return () => clearInterval(interval);
  }, [t.hero.events.length]);

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
      } catch {
        // Ignore browser autoplay block if any
      }
    } else {
      audio.pause();
    }
  };

  const handleBarSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const nextTime = ratio * duration;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const ev = t.hero.events[activeEvent];
  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <section
      className="relative min-h-screen flex flex-col items-center justify-center grid-bg overflow-hidden"
      style={{ paddingTop: "92px", paddingBottom: "4.5rem" }}
    >
      {/* Ambient background radial glows */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 75% 55% at 50% 50%, rgba(0,255,209,0.08) 0%, transparent 70%)",
        }}
      />
      <div
        className="absolute pointer-events-none"
        style={{
          top: "-120px",
          left: "50%",
          transform: "translateX(-50%)",
          width: "720px",
          height: "520px",
          background:
            "radial-gradient(ellipse, rgba(123,97,255,0.14) 0%, transparent 70%)",
          filter: "blur(55px)",
        }}
      />

      <div
        className="relative z-10 w-full text-center"
        style={{ maxWidth: "64rem", margin: "0 auto", padding: "0 1.5rem" }}
      >
        {/* Top row: Status pill + Pulsing 3D AI Voice Orb */}
        <div
          className={`flex flex-col items-center justify-center gap-6 transition-all duration-700 ${
            visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
          }`}
          style={{ marginBottom: "2.25rem" }}
        >
          <div
            className="inline-flex items-center gap-3 rounded-full border text-xs font-bold tracking-wide"
            style={{
              padding: "0.65rem 1.4rem",
              borderColor: "rgba(0,255,209,0.28)",
              background: "rgba(0,255,209,0.06)",
              color: "var(--cyan)",
            }}
          >
            <span
              className="w-2 h-2 rounded-full animate-pulse-glow"
              style={{ background: "var(--cyan)" }}
            />
            {t.hero.badge}
          </div>

          {/* Pulsing AI Voice Orb (Hlasové Jadro) */}
          <div
            onClick={() => void togglePlayback()}
            title={
              lang === "sk"
                ? "Kliknite pre prehratie ukážky hovoru"
                : "Click to play sample call"
            }
            className="relative flex items-center justify-center cursor-pointer group"
          >
            <div
              className="absolute w-20 h-20 rounded-full pointer-events-none"
              style={{
                border: "1px solid rgba(0, 255, 209, 0.38)",
                animation: "telioPulseRing 2.6s cubic-bezier(0.16, 1, 0.3, 1) infinite",
              }}
            />
            <div
              className="absolute w-20 h-20 rounded-full pointer-events-none"
              style={{
                border: "1px solid rgba(123, 97, 255, 0.42)",
                animation: "telioPulseRing 2.6s cubic-bezier(0.16, 1, 0.3, 1) 1.3s infinite",
              }}
            />
            <div
              className="relative w-16 h-16 rounded-full flex items-center justify-center transition-transform duration-300 group-hover:scale-105"
              style={{
                background:
                  "radial-gradient(circle at 30% 28%, #00FFD1 0%, #3bbef8 42%, #7B61FF 82%)",
                boxShadow:
                  isPlaying
                    ? "0 0 42px rgba(0,255,209,0.55), 0 0 80px rgba(123,97,255,0.35)"
                    : "0 0 30px rgba(0,255,209,0.35), 0 0 60px rgba(123,97,255,0.22)",
              }}
            >
              <div className="flex items-center gap-1 h-7">
                {[0.55, 0.85, 1, 0.75, 0.5].map((scale, idx) => (
                  <span
                    key={idx}
                    className="w-1 rounded-full bg-[#050508]"
                    style={{
                      height: `${Math.round(scale * 24)}px`,
                      animation: `telioEqBounce ${
                        isPlaying ? 0.42 + idx * 0.08 : 0.9 + idx * 0.14
                      }s ease-in-out ${idx * 0.11}s infinite`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Headline */}
        <h1
          className={`font-semibold transition-all duration-700 delay-100 ${
            visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
          }`}
          style={{
            fontFamily: "var(--font-poppins), sans-serif",
            fontSize: "clamp(2.75rem, 7.4vw, 6rem)",
            letterSpacing: "-0.04em",
            lineHeight: 1.16,
            marginBottom: "1.75rem",
          }}
        >
          <span className="text-white">{t.hero.h1a}</span>
          <br />
          <span className="text-gradient">{t.hero.h1b}</span>
        </h1>

        {/* Subheadline */}
        <p
          className={`mx-auto text-center transition-all duration-700 delay-200 ${
            visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
          }`}
          style={{
            maxWidth: "820px",
            fontSize: "clamp(1rem, 1.7vw, 1.18rem)",
            color: "var(--text-muted)",
            lineHeight: 1.65,
            marginBottom: "2.75rem",
          }}
        >
          {t.hero.sub}
        </p>

        {/* Hidden real audio element */}
        <audio
          ref={audioRef}
          preload="metadata"
          src="/audio/telio-ukazka-hovoru.mp3"
          onLoadedMetadata={(e) => {
            if (e.currentTarget.duration && Number.isFinite(e.currentTarget.duration)) {
              setDuration(e.currentTarget.duration);
            }
          }}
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

        {/* Animated Border-Beam Dark Glass Console */}
        <div
          className={`relative mx-auto w-full transition-all duration-700 delay-300 ${
            visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
          }`}
          style={{ maxWidth: "720px" }}
        >
          <div className="telio-border-beam-wrap shadow-[0_20px_60px_rgba(0,0,0,0.65),0_0_45px_rgba(0,255,209,0.08)]">
            <div
              className="relative rounded-[19px] p-4 sm:p-5"
              style={{
                background: "rgba(11, 11, 20, 0.94)",
                backdropFilter: "blur(20px)",
              }}
            >
              {/* Top Interactive Controls: Custom Dark Player + Free Test Call CTA */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex items-center gap-3.5 flex-1 min-w-0">
                  {/* Gradient Play / Pause Button */}
                  <button
                    type="button"
                    onClick={() => void togglePlayback()}
                    aria-label={
                      isPlaying
                        ? lang === "sk"
                          ? "Pozastaviť ukážku hovoru"
                          : "Pause sample call"
                        : lang === "sk"
                          ? "Prehrať ukážku hovoru"
                          : "Play sample call"
                    }
                    className="w-12 h-12 shrink-0 rounded-xl flex items-center justify-center transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer"
                    style={{
                      background: "linear-gradient(135deg, #00FFD1 0%, #7B61FF 100%)",
                      color: "#050508",
                      boxShadow: "0 0 24px rgba(0, 255, 209, 0.35)",
                    }}
                  >
                    {isPlaying ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </button>

                  {/* Title, Timer & Interactive Scrubbable Waveform */}
                  <div className="flex-1 min-w-0 text-left">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white truncate">
                        <Headset className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--cyan)" }} />
                        <span className="truncate">
                          {lang === "sk" ? "Ukážka hovoru s Teliom" : "Sample call with Telio"}
                        </span>
                      </span>
                      <span
                        className="font-mono text-xs font-semibold shrink-0 tabular-nums"
                        style={{ color: "var(--cyan)" }}
                      >
                        {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
                      </span>
                    </div>

                    {/* Click-to-seek animated cyan/purple waveform bars */}
                    <div
                      onClick={handleBarSeek}
                      role="slider"
                      aria-label={lang === "sk" ? "Priebeh ukážky hovoru" : "Sample call progress"}
                      aria-valuemin={0}
                      aria-valuemax={Math.round(duration)}
                      aria-valuenow={Math.round(currentTime)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        const audio = audioRef.current;
                        if (!audio) return;
                        if (e.key === "ArrowRight") {
                          audio.currentTime = Math.min(duration, audio.currentTime + 5);
                        } else if (e.key === "ArrowLeft") {
                          audio.currentTime = Math.max(0, audio.currentTime - 5);
                        } else if (e.key === " " || e.key === "Enter") {
                          e.preventDefault();
                          void togglePlayback();
                        }
                      }}
                      className="flex items-center gap-[3px] h-7 cursor-pointer select-none py-0.5"
                    >
                      {WAVEFORM_BARS.map((heightPct, idx) => {
                        const barPos = idx / WAVEFORM_BARS.length;
                        const isPlayed = currentTime > 0 && barPos <= progressRatio;
                        const idleColor =
                          barPos < 0.45
                            ? "rgba(0, 255, 209, 0.42)"
                            : barPos < 0.8
                              ? "rgba(123, 97, 255, 0.42)"
                              : "rgba(255, 255, 255, 0.2)";
                        const activeColor =
                          barPos < 0.5 ? "#00FFD1" : "#9B84FF";

                        return (
                          <span
                            key={idx}
                            className="flex-1 rounded-full transition-colors duration-200"
                            style={{
                              height: `${Math.max(22, heightPct)}%`,
                              background: isPlayed ? activeColor : idleColor,
                              boxShadow: isPlayed
                                ? "0 0 8px rgba(0, 255, 209, 0.35)"
                                : "none",
                              animation: isPlaying
                                ? `telioEqBounce ${0.44 + (idx % 5) * 0.11}s ease-in-out ${
                                    (idx % 4) * 0.08
                                  }s infinite`
                                : "none",
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Primary Live Call CTA Button */}
                <DemoCallButton
                  variant="console"
                  businessType="taxi"
                  backendUrl="https://hlasovyasistent-652999054235.europe-west3.run.app"
                  customLabel={
                    lang === "sk" ? "Skúšobný hovor zdarma" : "Free Test Call"
                  }
                  color="#7B61FF"
                  icon={<Phone className="w-4 h-4 relative z-10 shrink-0" />}
                />
              </div>

              {/* Separated Bottom Live Activity Strip — zero overlap with waveform */}
              <div
                className="mt-4 pt-3 flex items-center justify-between gap-3 text-xs"
                style={{ borderTop: "1px solid rgba(255, 255, 255, 0.08)" }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0 animate-pulse-glow"
                    style={{ background: "var(--cyan)" }}
                  />
                  <span
                    className="font-mono text-[11px] tracking-wider shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {t.hero.live}
                  </span>
                  <span className="text-white/20 shrink-0">|</span>
                  <div
                    key={activeEvent}
                    className="flex items-center gap-1.5 min-w-0 truncate"
                    style={{ animation: "fadeInUp 0.38s ease" }}
                  >
                    <span className="shrink-0">{ev.emoji}</span>
                    <span
                      className="font-semibold truncate"
                      style={{
                        color:
                          activeEvent % 2 === 0 ? "var(--cyan)" : "#a78bfa",
                      }}
                    >
                      {ev.text}
                    </span>
                  </div>
                </div>
                <span
                  key={`time-${activeEvent}`}
                  className="text-[11px] shrink-0 tabular-nums"
                  style={{
                    color: "var(--text-muted)",
                    animation: "fadeInUp 0.38s ease",
                  }}
                >
                  {ev.time}
                </span>
              </div>
            </div>
          </div>

          <p
            className="mt-3.5 text-xs font-medium text-center"
            style={{ color: "var(--text-muted)", opacity: 0.85 }}
          >
            {lang === "sk"
              ? "Vyskúšajte úplne zadarmo nášho hlasového asistenta Telio priamo cez mikrofón"
              : "Try our Telio voice assistant completely for free directly via your microphone"}
          </p>
        </div>
      </div>

      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes telioPulseRing {
          0% { transform: scale(0.82); opacity: 0.78; }
          100% { transform: scale(1.55); opacity: 0; }
        }
        @keyframes telioEqBounce {
          0%, 100% { transform: scaleY(0.38); }
          50% { transform: scaleY(1); }
        }
        @keyframes telioBorderSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        .telio-border-beam-wrap {
          position: relative;
          overflow: hidden;
          border-radius: 20px;
          padding: 1.5px;
          background: rgba(255, 255, 255, 0.08);
        }
        .telio-border-beam-wrap::before {
          content: "";
          position: absolute;
          inset: -140%;
          background: conic-gradient(
            from 0deg,
            transparent 0deg 255deg,
            rgba(0, 255, 209, 0.9) 305deg,
            rgba(123, 97, 255, 0.95) 350deg,
            transparent 360deg
          );
          animation: telioBorderSpin 5s linear infinite;
        }
      `}</style>
    </section>
  );
}
