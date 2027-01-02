"use client";

import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";

function PlanetaLevocaLogo() {
  return (
    <svg
      viewBox="0 0 240 86"
      className="h-14 sm:h-16 w-auto select-none"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Planéta Levoča Café & Restaurant"
    >
      <defs>
        <radialGradient id="planetaSphere" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFF7B2" />
          <stop offset="48%" stopColor="#FACC15" />
          <stop offset="85%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </radialGradient>
        <linearGradient id="planetaCrown" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>

      {/* Flowing "planéta" script */}
      <text
        x="120"
        y="27"
        textAnchor="middle"
        fill="#FFFFFF"
        stroke="#050508"
        strokeWidth="0.6"
        style={{
          fontFamily: "'Cormorant Garamond', Georgia, serif",
          fontStyle: "italic",
          fontWeight: 700,
          fontSize: "27px",
          letterSpacing: "0.02em",
        }}
      >
        planéta
      </text>

      {/* Bold "LEV" */}
      <text
        x="101"
        y="55"
        textAnchor="end"
        fill="#F8FAFC"
        style={{
          fontFamily: "var(--font-poppins), Inter, sans-serif",
          fontWeight: 800,
          fontSize: "25px",
          letterSpacing: "0.04em",
        }}
      >
        LEV
      </text>

      {/* Saturn Planet replacing "O" (back ring arc + sphere + front ring arc) */}
      <g transform="translate(119, 46)">
        {/* Back half of ring */}
        <path
          d="M -16 6 A 17 5.5 -22 0 1 16 -6"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="2.1"
          fill="none"
        />
        {/* Golden planet body */}
        <circle cx="0" cy="0" r="10.5" fill="url(#planetaSphere)" />
        {/* Front half of ring */}
        <path
          d="M 16 -6 A 17 5.5 -22 0 1 -16 6"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
        />
      </g>

      {/* Golden Royal Crown acting as the caron over "C" -> "Č" */}
      <g transform="translate(139.5, 27.5)">
        <path
          d="M1 7.5 L0 2 L4 5 L7.5 0.8 L11 5 L15 2 L14 7.5 Z"
          fill="url(#planetaCrown)"
        />
        <rect x="1.2" y="8.2" width="12.6" height="1.6" rx="0.8" fill="#FBBF24" />
      </g>

      {/* Bold "CA" */}
      <text
        x="137"
        y="55"
        textAnchor="start"
        fill="#F8FAFC"
        style={{
          fontFamily: "var(--font-poppins), Inter, sans-serif",
          fontWeight: 800,
          fontSize: "25px",
          letterSpacing: "0.04em",
        }}
      >
        CA
      </text>

      {/* Golden "Café & Restaurant" */}
      <text
        x="120"
        y="76"
        textAnchor="middle"
        fill="#F59E0B"
        style={{
          fontFamily: "'Cormorant Garamond', Georgia, serif",
          fontStyle: "italic",
          fontWeight: 600,
          fontSize: "17.5px",
          letterSpacing: "0.03em",
        }}
      >
        Café &amp; Restaurant
      </text>
    </svg>
  );
}

function AutoservisOravecLogo() {
  return (
    <div className="flex items-center gap-3.5 select-none" role="img" aria-label="Autoservis Oravec">
      {/* Circular Piston & Rod Seal Badge */}
      <svg
        viewBox="0 0 88 88"
        className="h-14 w-14 sm:h-15 sm:w-15 shrink-0"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <path id="oravecTopArc" d="M 14.5 44 A 29.5 29.5 0 1 1 73.5 44" />
          <path id="oravecBotArc" d="M 9.5 45 A 34.5 34.5 0 0 0 78.5 45" />
          <linearGradient id="chromeMetal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="50%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#94A3B8" />
          </linearGradient>
        </defs>

        {/* Double Outer Metallic Ring */}
        <circle cx="44" cy="44" r="39" stroke="#E2E8F0" strokeWidth="2.2" fill="rgba(15,23,42,0.85)" />
        <circle cx="44" cy="44" r="24.5" stroke="rgba(226,232,240,0.55)" strokeWidth="1.5" fill="#090D16" />

        {/* Arched Top & Bottom Seal Text */}
        <text
          fill="#F8FAFC"
          style={{
            fontFamily: "Inter, sans-serif",
            fontWeight: 800,
            fontSize: "7.6px",
            letterSpacing: "0.14em",
          }}
        >
          <textPath href="#oravecTopArc" startOffset="50%" textAnchor="middle">
            AUTOSERVIS
          </textPath>
        </text>
        <text
          fill="#F8FAFC"
          style={{
            fontFamily: "Inter, sans-serif",
            fontWeight: 800,
            fontSize: "8px",
            letterSpacing: "0.16em",
          }}
        >
          <textPath href="#oravecBotArc" startOffset="50%" textAnchor="middle">
            ORAVEC
          </textPath>
        </text>

        {/* Diagonal Piston & Connecting Rod Emblem across seal */}
        <g transform="translate(44, 44) rotate(-18)">
          {/* Left big-end rod bearing */}
          <circle cx="-27" cy="0" r="8.5" fill="#0F172A" stroke="url(#chromeMetal)" strokeWidth="3.2" />
          <circle cx="-27" cy="0" r="3.8" fill="#E2E8F0" />
          {/* Connecting rod shaft */}
          <rect x="-19" y="-4.2" width="29" height="8.4" rx="2.5" fill="url(#chromeMetal)" />
          <line x1="-15" y1="0" x2="7" y2="0" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
          {/* Stylized grip knuckles around middle of shaft */}
          <rect x="-9" y="-7.5" width="11" height="15" rx="3.5" fill="#1E293B" stroke="#E2E8F0" strokeWidth="1.6" />
          <line x1="-5.5" y1="-7" x2="-5.5" y2="7" stroke="#94A3B8" strokeWidth="1.1" />
          <line x1="-2" y1="-7" x2="-2" y2="7" stroke="#94A3B8" strokeWidth="1.1" />
          {/* Right cylindrical piston head */}
          <rect x="10" y="-11" width="19" height="22" rx="3" fill="url(#chromeMetal)" stroke="#0F172A" strokeWidth="1.4" />
          {/* Piston compression ring grooves */}
          <line x1="23" y1="-10.5" x2="23" y2="10.5" stroke="#0F172A" strokeWidth="1.6" />
          <line x1="26" y1="-10.5" x2="26" y2="10.5" stroke="#0F172A" strokeWidth="1.6" />
          {/* Piston wrist pin */}
          <circle cx="17.5" cy="0" r="3.2" fill="#0F172A" />
        </g>
      </svg>

      {/* Clean Brand Wordmark Lockup */}
      <div className="text-left leading-none">
        <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-400">
          Autoservis
        </div>
        <div className="mt-1 text-lg sm:text-xl font-extrabold uppercase tracking-tight text-white">
          ORAVEC
        </div>
      </div>
    </div>
  );
}

function LeutschauCafeLogo() {
  return (
    <svg
      viewBox="0 0 235 84"
      className="h-14 sm:h-16 w-auto select-none"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Leutschau Café — Založené 2012"
    >
      {/* Top vintage "ZALOŽENÉ 2012" */}
      <text
        x="124"
        y="16"
        textAnchor="middle"
        fill="#EAB308"
        opacity="0.9"
        style={{
          fontFamily: "Inter, sans-serif",
          fontWeight: 800,
          fontSize: "8.5px",
          letterSpacing: "0.24em",
        }}
      >
        ZALOŽENÉ 2012
      </text>

      {/* Historic Heraldic Shield Crest (top-left, inspired by Levoča sign) */}
      <g transform="translate(14, 15)">
        {/* Tiny crown over shield */}
        <path d="M5 5 L4 1.5 L7.5 3.5 L10 0.5 L12.5 3.5 L16 1.5 L15 5 Z" fill="#EAB308" />
        {/* Shield body */}
        <path
          d="M3 6.5 H17 V15.5 C17 21 10 24.5 10 24.5 C10 24.5 3 21 3 15.5 Z"
          fill="#1E293B"
          stroke="#E2E8F0"
          strokeWidth="1.3"
        />
        {/* Red & blue heraldic quarters */}
        <path d="M3.7 7.2 H10 V15 H3.7 Z" fill="#DC2626" />
        <path d="M10 7.2 H16.3 V15 H10 Z" fill="#1D4ED8" />
        <line x1="10" y1="9" x2="10" y2="22" stroke="#F8FAFC" strokeWidth="1.2" />
        <line x1="6.5" y1="12" x2="13.5" y2="12" stroke="#F8FAFC" strokeWidth="1.2" />
      </g>

      {/* Tilted Vintage Brush Script "Leutschau" + Signature Diagonal Red Ribbon Tail */}
      <g transform="rotate(-7 122 46)">
        <text
          x="122"
          y="48"
          textAnchor="middle"
          fill="#EF4444"
          stroke="#FDE68A"
          strokeWidth="0.45"
          style={{
            fontFamily: "'Cormorant Garamond', Georgia, serif",
            fontStyle: "italic",
            fontWeight: 700,
            fontSize: "37px",
            letterSpacing: "0.01em",
          }}
        >
          Leutschau
        </text>
        {/* Vintage sweeping underline pennon */}
        <path
          d="M 46 55 Q 124 49 198 47 L 191 52.5 Q 122 54.5 46 56.5 Z"
          fill="#DC2626"
        />
      </g>

      {/* Bold Vintage Block "CAFÉ" tucked bottom-right */}
      <text
        x="196"
        y="76"
        textAnchor="end"
        fill="#FBBF24"
        style={{
          fontFamily: "var(--font-poppins), Inter, sans-serif",
          fontWeight: 800,
          fontSize: "19px",
          letterSpacing: "0.14em",
        }}
      >
        CAFÉ
      </text>
    </svg>
  );
}

function JdmLiftsLogo() {
  return (
    <div className="flex items-center gap-3.5 select-none" role="img" aria-label="JDM lifts — Montáž a demontáž výťahov">
      {/* Double-frame Elevator Doorway Icon with Down & Up Yellow Arrows */}
      <svg
        viewBox="0 0 64 64"
        className="h-13 w-13 sm:h-14 sm:w-14 shrink-0"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Outer elevator frame (open slots on sides for arrows) */}
        <path
          d="M10 18 V8 H54 V26 M54 50 V58 H10 V42"
          stroke="#E2E8F0"
          strokeWidth="3.2"
          strokeLinecap="square"
        />
        {/* Inner elevator door panels */}
        <rect x="17" y="14" width="30" height="38" stroke="#94A3B8" strokeWidth="2.2" />
        <line x1="32" y1="14" x2="32" y2="52" stroke="#E2E8F0" strokeWidth="2.4" />

        {/* Left Golden Down Arrow */}
        <path
          d="M7 22 H13 V31 H17.5 L10 40 L2.5 31 H7 Z"
          fill="#FACC15"
        />

        {/* Right Golden Up Arrow */}
        <path
          d="M54 27 L61.5 36 H57 V45 H51 V36 H46.5 Z"
          fill="#FACC15"
        />
      </svg>

      {/* "JDM lifts" + Subtitle */}
      <div className="text-left leading-none">
        <div className="flex items-baseline gap-1.5">
          <span
            className="text-2xl sm:text-[26px] font-black tracking-tight text-white"
            style={{ fontFamily: "var(--font-poppins), Inter, sans-serif" }}
          >
            JDM
          </span>
          <span
            className="text-2xl sm:text-[27px] font-bold italic text-[#FACC15]"
            style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
          >
            lifts
          </span>
        </div>
        <div className="mt-1 text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 leading-tight">
          Montáž – Demontáž
          <span className="block text-center sm:text-left">Výťahov</span>
        </div>
      </div>
    </div>
  );
}

function AtelierInakLogo() {
  return (
    <div className="flex items-center gap-3 select-none" role="img" aria-label="Ateliér Inak">
      {/* White Circular Cottage Sketch Medallion */}
      <svg
        viewBox="0 0 56 56"
        className="h-12 w-12 sm:h-13 sm:w-13 shrink-0"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="28" cy="28" r="26.5" fill="#FFFFFF" />
        {/* Top framing arch */}
        <path
          d="M 8.5 33.5 A 19.5 19.5 0 0 1 47.5 33.5"
          stroke="#18181B"
          strokeWidth="1.15"
          fill="none"
        />
        {/* Pitched roof & chimney */}
        <path
          d="M 16.5 25 L 27.5 14.2 L 37.5 24.5"
          stroke="#18181B"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="M 32.2 19 V 15.2 H 35 V 21.5"
          stroke="#18181B"
          strokeWidth="1.25"
          strokeLinejoin="round"
          fill="none"
        />
        <circle cx="34.8" cy="12.2" r="1.5" stroke="#18181B" strokeWidth="0.9" fill="none" />
        {/* Cottage walls */}
        <path
          d="M 19.8 23.8 V 35 M 34.8 23.8 V 35"
          stroke="#18181B"
          strokeWidth="1.85"
          strokeLinecap="round"
        />
        {/* Tiny "INAK" inside house */}
        <text
          x="27.3"
          y="31.3"
          textAnchor="middle"
          fill="#18181B"
          style={{
            fontFamily: "Inter, sans-serif",
            fontWeight: 900,
            fontSize: "5.2px",
            letterSpacing: "0.05em",
          }}
        >
          INAK
        </text>
        {/* Bottom curved hill banner lines */}
        <path
          d="M 8 40 Q 28 31.8 48 40"
          stroke="#18181B"
          strokeWidth="1.5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M 10 43.2 Q 28 35.4 46 43.2"
          stroke="#18181B"
          strokeWidth="1.2"
          strokeLinecap="round"
          fill="none"
        />
      </svg>

      {/* "ATELIÉR INAK" Lockup */}
      <div className="flex items-baseline gap-1.5 whitespace-nowrap leading-none">
        <span
          className="text-lg sm:text-[21px] font-medium tracking-[0.04em] text-white"
          style={{ fontFamily: "Inter, sans-serif" }}
        >
          ATELIÉR
        </span>
        <span
          className="text-lg sm:text-[21px] font-extrabold tracking-[0.04em] text-[#EA7B26]"
          style={{ fontFamily: "Inter, sans-serif" }}
        >
          INAK
        </span>
      </div>
    </div>
  );
}

const COMB_TEETH_X = Array.from({ length: 29 }, (_, i) => 22.5 + i * 4.1);

function KadernictvoTomiLogo() {
  return (
    <svg
      viewBox="0 0 226 86"
      className="h-14 sm:h-16 w-auto select-none"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="TOMI — Pánske kaderníctvo"
    >
      {/* Left & Center: Barber Comb + Knock-out "TOMI" + "PÁNSKE KADERNÍCTVO" */}
      <g transform="rotate(-3 84 42)">
        {/* Comb bottom spine */}
        <rect x="12" y="38" width="140" height="9.5" rx="4.5" fill="#F8FAFC" />
        {/* Comb outer end posts */}
        <path d="M 12 43 V 20 C 12 16.5 14.8 14.5 18 14.5 H 20.2 V 42 Z" fill="#F8FAFC" />
        <path d="M 152 43 V 19 C 152 15.8 149.2 14 146 14 H 143.8 V 42 Z" fill="#F8FAFC" />
        {/* Fine vertical comb teeth */}
        {COMB_TEETH_X.map((xPos, idx) => (
          <rect
            key={idx}
            x={xPos}
            y={14.5}
            width="2.1"
            height="25"
            rx="0.9"
            fill="#F8FAFC"
          />
        ))}

        {/* Knock-out bold serif "TOMI" */}
        <text
          x="82"
          y="47"
          textAnchor="middle"
          fill="#FFFFFF"
          stroke="#0C0D16"
          strokeWidth="5.2"
          strokeLinejoin="round"
          style={{
            paintOrder: "stroke fill",
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontWeight: 900,
            fontSize: "34px",
            letterSpacing: "0.05em",
          }}
        >
          TOMI
        </text>

        {/* Subtitle underneath comb */}
        <text
          x="83"
          y="63"
          textAnchor="middle"
          fill="#F1F5F9"
          style={{
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontWeight: 700,
            fontSize: "10px",
            letterSpacing: "0.04em",
          }}
        >
          PÁNSKE KADERNÍCTVO
        </text>
      </g>

      {/* Right: Open White Barber Shears / Scissors */}
      <g>
        {/* Left-top to right-bottom blade */}
        <path
          d="M 162 7 L 176.5 41 L 190 61 L 185.5 63.5 L 171.5 43 Z"
          fill="#F8FAFC"
        />
        {/* Right-top to left-bottom blade */}
        <path
          d="M 193 7 L 181 41 L 167.5 60.5 L 172 63 L 185.5 43 Z"
          fill="#F8FAFC"
        />
        {/* Dark pivot screw */}
        <circle cx="178.2" cy="41.8" r="1.9" fill="#0C0D16" />
        {/* Finger rings */}
        <circle cx="165.5" cy="69" r="7.8" stroke="#F8FAFC" strokeWidth="3.8" fill="none" />
        <circle cx="192" cy="71" r="7.8" stroke="#F8FAFC" strokeWidth="3.8" fill="none" />
        {/* Classic barber pinky-rest tang */}
        <path
          d="M 198.5 75.5 Q 203.5 81 209.5 81.5"
          stroke="#F8FAFC"
          strokeWidth="3.1"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
}

function NarodneTenisoveCentrumLogo() {
  return (
    <div
      className="flex items-center whitespace-nowrap select-none leading-none"
      role="img"
      aria-label="Národné tenisové centrum"
      style={{
        fontFamily: "var(--font-poppins), Inter, sans-serif",
        fontWeight: 800,
        letterSpacing: "-0.02em",
      }}
    >
      <span className="text-[16.5px] sm:text-[19.5px] text-white">NÁRODNÉ</span>
      <span className="ml-2 sm:ml-2.5 text-[16.5px] sm:text-[19.5px] text-white">TENIS</span>

      {/* Optic-Yellow Tennis Ball replacing "O" with signature double S-seam */}
      <svg
        viewBox="0 0 24 24"
        className="mx-[1.5px] h-[17px] w-[17px] sm:h-[20px] sm:w-[20px] shrink-0 -translate-y-[0.5px]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="ntcTennisBall" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="55%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#CA8A04" />
          </radialGradient>
          <clipPath id="ntcBallClip">
            <circle cx="12" cy="12" r="10.8" />
          </clipPath>
        </defs>

        <g clipPath="url(#ntcBallClip)">
          <circle cx="12" cy="12" r="10.8" fill="url(#ntcTennisBall)" />
          {/* Double parallel curved white tennis ball seam */}
          <path
            d="M 1.5 16.8 C 8.2 16.8, 10.2 13.2, 11.4 10.4 C 12.6 7.6, 15.2 4.8, 22.5 5.2"
            stroke="#FFFFFF"
            strokeWidth="1.45"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 2.5 19.3 C 9.6 19.2, 12.0 15.2, 13.2 12.2 C 14.4 9.2, 16.8 7.2, 23.2 7.7"
            stroke="#FFFFFF"
            strokeWidth="1.45"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      </svg>

      <span className="text-[16.5px] sm:text-[19.5px] text-white">VÉ</span>
      <span className="ml-2 sm:ml-2.5 text-[16.5px] sm:text-[19.5px] text-white">CENTRUM</span>
    </div>
  );
}

const CLIENTS = [
  {
    id: "narodne-tenisove-centrum",
    name: "Národné tenisové centrum",
    renderLogo: () => <NarodneTenisoveCentrumLogo />,
  },
  {
    id: "planeta-levoca",
    name: "Planéta Levoča",
    renderLogo: () => <PlanetaLevocaLogo />,
  },
  {
    id: "autoservis-oravec",
    name: "Autoservis Oravec",
    renderLogo: () => <AutoservisOravecLogo />,
  },
  {
    id: "leutschau-cafe",
    name: "Leutschau Café",
    renderLogo: () => <LeutschauCafeLogo />,
  },
  {
    id: "jdm-lifts",
    name: "JDM lifts",
    renderLogo: () => <JdmLiftsLogo />,
  },
  {
    id: "atelier-inak",
    name: "Ateliér Inak",
    renderLogo: () => <AtelierInakLogo />,
  },
  {
    id: "kadernictvo-tomi",
    name: "Kaderníctvo Tomi",
    renderLogo: () => <KadernictvoTomiLogo />,
  },
];

export default function ClientsMarquee() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const { lang } = useLang();

  useEffect(() => {
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setInView(true);
      },
      { threshold: 0.08 }
    );
    if (sectionRef.current) obs.observe(sectionRef.current);
    return () => obs.disconnect();
  }, []);

  // Repeat the 4 clients twice inside each half-track (8 cards per half) so even ultra-wide screens never show a gap
  const halfTrackItems = [...CLIENTS, ...CLIENTS];

  return (
    <section
      id="clients"
      ref={sectionRef}
      className="relative overflow-hidden"
      style={{
        paddingTop: "clamp(3.5rem, 6vw, 5.5rem)",
        paddingBottom: "clamp(3.5rem, 6vw, 5.5rem)",
      }}
    >
      {/* Top & bottom subtle gradient hairlines */}
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[min(90%,48rem)] h-px pointer-events-none"
        style={{
          background:
            "linear-gradient(90deg, transparent, rgba(0,255,209,0.28), rgba(123,97,255,0.28), transparent)",
        }}
      />
      <div
        className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[min(90%,48rem)] h-px pointer-events-none"
        style={{
          background:
            "linear-gradient(90deg, transparent, rgba(0,255,209,0.28), rgba(123,97,255,0.28), transparent)",
        }}
      />

      {/* Ambient radial glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 70% 55% at 50% 50%, rgba(0,255,209,0.04) 0%, rgba(123,97,255,0.04) 45%, transparent 72%)",
        }}
      />

      {/* Section Header */}
      <div className="relative mx-auto max-w-5xl px-4 sm:px-6">
        <div
          className={`flex flex-col items-center text-center transition-all duration-700 ${
            inView ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
          }`}
          style={{ marginBottom: "clamp(2rem, 4.5vw, 3.25rem)" }}
        >
          <div
            className="inline-block text-xs font-semibold tracking-widest uppercase px-4 py-2 rounded-lg"
            style={{
              color: "var(--cyan)",
              background: "rgba(0,255,209,0.07)",
              border: "1px solid rgba(0,255,209,0.18)",
              marginBottom: "1.25rem",
            }}
          >
            {lang === "en" ? "References" : "Referencie"}
          </div>

          <h2
            className="font-extrabold text-white"
            style={{
              fontSize: "clamp(1.9rem, 4.5vw, 3.25rem)",
              letterSpacing: "-0.03em",
              lineHeight: 1.12,
              marginBottom: "0.9rem",
            }}
          >
            {lang === "en" ? "Our satisfied " : "Naši spokojní "}
            <span className="text-gradient">
              {lang === "en" ? "clients." : "klienti."}
            </span>
          </h2>

          <p
            className="max-w-3xl px-2 text-sm sm:text-base lg:whitespace-nowrap"
            style={{ color: "var(--text-muted)", lineHeight: 1.65 }}
          >
            {lang === "en"
              ? "Businesses and venues relying on Telio every day to handle customer calls and bookings."
              : "Firmy a prevádzky, ktorým Telio denne pomáha spoľahlivo vybavovať hovory a zákazníkov."}
          </p>
        </div>
      </div>

      {/* Infinite Smooth Marquee Belt with Soft Edge Fade */}
      <div
        className={`relative mx-auto max-w-[92rem] overflow-hidden transition-opacity duration-700 delay-150 ${
          inView ? "opacity-100" : "opacity-0"
        }`}
        style={{
          WebkitMaskImage:
            "linear-gradient(to right, transparent 0%, black 8%, black 92%, transparent 100%)",
          maskImage:
            "linear-gradient(to right, transparent 0%, black 8%, black 92%, transparent 100%)",
        }}
      >
        <div className="telio-marquee-track flex w-max py-2">
          {[0, 1].map((trackHalf) => (
            <div
              key={trackHalf}
              aria-hidden={trackHalf === 1}
              className="flex shrink-0 items-center gap-4 pr-4 sm:gap-6 sm:pr-6"
            >
              {halfTrackItems.map((client, idx) => (
                <div
                  key={`${trackHalf}-${client.id}-${idx}`}
                  className="group relative flex h-[96px] min-w-[245px] w-auto sm:h-[112px] sm:min-w-[290px] shrink-0 items-center justify-center rounded-2xl px-6 sm:px-8 transition-all duration-300 hover:-translate-y-1"
                  style={{
                    background: "rgba(12, 13, 22, 0.86)",
                    border: "1px solid rgba(255, 255, 255, 0.08)",
                    boxShadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
                  }}
                >
                  {/* Subtle hover border & surface glow */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                    style={{
                      border: "1px solid rgba(0, 255, 209, 0.32)",
                      background:
                        "radial-gradient(180px circle at 50% 50%, rgba(0,255,209,0.07), rgba(123,97,255,0.05) 60%, transparent 100%)",
                    }}
                  />
                  <div className="relative z-10 flex items-center justify-center opacity-90 transition-all duration-300 group-hover:opacity-100 group-hover:scale-[1.03]">
                    {client.renderLogo()}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <style>{`
        @keyframes telioMarqueeScroll {
          0% {
            transform: translate3d(0, 0, 0);
          }
          100% {
            transform: translate3d(-50%, 0, 0);
          }
        }
        .telio-marquee-track {
          animation: telioMarqueeScroll 54s linear infinite;
          will-change: transform;
        }
        .telio-marquee-track:hover {
          animation-play-state: paused;
        }
        @media (prefers-reduced-motion: reduce) {
          .telio-marquee-track {
            animation-duration: 80s;
          }
        }
      `}</style>
    </section>
  );
}
