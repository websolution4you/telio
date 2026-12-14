"use client";

import { createContext, useContext, useState, ReactNode } from "react";

export type Lang = "en" | "sk";

export const translations = {
  en: {
    nav: {
      howItWorks: "How it works",
      aboutTelio: "About Telio",
      useCases: "Use cases",
      features: "Features",
      pricing: "Pricing",
      about: "About us",
      cta: "Get Early Access",
    },
    aboutUs: {
      badge: "Team",
      h2a: "The minds behind",
      h2b: "Telio",
      cartesiaSupport: "Voice AI development and the Telio assistant are supported by Cartesia Startups and a Google\u00A0for\u00A0Startups grant.",
      kamil: {
        name: "Kamil",
        role: "Co-founder & AI Architect",
        description: "Kamil is the co-founder and AI architect of Telio. He is responsible for the technological vision of the product, design of AI agents, backend architecture, and connecting voice technologies with real business processes. His goal is to build scalable and reliable AI solutions ready for deployment in real operations.",
        linkedin: "https://www.linkedin.com/in/kamil-bartko-3b4945400"
      },
      peto: {
        name: "Peťo",
        role: "Co-founder & Product Lead",
        description: "Peťo is the co-founder and Product Lead of Telio. He is responsible for the product vision, user experience, analytics, and connecting customer needs with the technological capabilities of the product. He focuses on ensuring Telio solves specific business problems and brings measurable value to companies.",
        linkedin: "https://www.linkedin.com/in/peter-kalavsky-9ab56186"
      }
    },
    aboutTelio: {
      badge: "About Telio",
      title: "Slovak AI Startup",
      text: "Telio was founded in November 2025 as a project by two co-founders who bridge AI technology, product thinking, and real business needs. From the beginning, we focused on building a practical AI solution for businesses that daily handle calls, orders, reservations, and other customer communications. Gradually, we have developed Telio from its original idea into a functional product with an AI voice assistant, chatbot, analytics, pricing, and specific use cases for businesses. We are building Telio as a practical tool for businesses that want to automate communication and get a better overview of their operations."
    },
    hero: {
      badge: "Telio is online",
      h1a: "Your business,",
      h1b: "always on the line.",
      sub: "Telio is your 24/7 voice assistant. It answers every call, speaks naturally in Slovak and other languages, books appointments, dispatches taxis — and never takes a day off.",
      cta1: "Get Early Access →",
      cta2: "See how it works",
      statResponse: "Response time",
      statAvail: "Always available",
      statCalls: "Calls answered",
      statLang: "Languages",
      live: "LIVE",
      events: [
        { emoji: "📅", text: "Table for four people — booked", time: "just now" },
        { emoji: "🚕", text: "Taxi to Tesco — dispatched", time: "2s ago" },
        { emoji: "🦷", text: "Appointment confirmed", time: "15s ago" },
        { emoji: "📅", text: "Table for two — booked", time: "32s ago" },
        { emoji: "🚕", text: "Taxi to Hospital — dispatched", time: "1m ago" },
      ],
      scroll: "scroll",
      assistantLabel: "Call our AI assistant directly from the web",
      pizzeriaLabel: "Try the demo version to see how Telio works for ordering pizza.",
      assistantCta: "Telio Assistant",
    },
    stats: [
      { value: "< 2s", label: "Average response time", sub: "From ring to first word" },
      { value: "24/7", label: "Always available", sub: "No breaks, no sick days" },
      { value: "100%", label: "Calls answered", sub: "Zero missed opportunities" },
      { value: "∞", label: "Business types", sub: "One platform, all industries" },
    ],
    howItWorks: {
      badge: "How it works",
      h2a: "From ring to resolved",
      h2b: "in seconds.",
      steps: [
        {
          number: "01",
          title: "Customer calls your number",
          description: "The call is instantly redirected to Telio. Telio answers instantly — no waiting, no voicemail. Greets the caller in your business name, just like a real receptionist.",
          detail: "",
        },
        {
          number: "02",
          title: "Telio understands and responds",
          description: "Natural conversation powered by newest AI technologies. Telio understands intent, asks follow-up questions, checks availability, and takes action — all in real time.",
          detail: "",
        },
        {
          number: "03",
          title: "You get instant notifications",
          description: "WhatsApp message to your driver. Calendar event created. Booking confirmed. Everything documented — zero effort on your side.",
          detail: "",
        },
      ],
      step: "STEP",
    },
    useCases: {
      badge: "Use cases",
      h2a: "One AI agent.",
      h2b: "Any business.",
            actionLine: "Action completed · Reservation system updated",
      liveLabel: "TELIO · LIVE CALL SIMULATION",
      cases: [
                {
          id: "sports-center", emoji: "🎾", label: "Tennis Center",
          title: "Court bookings without waiting on the phone",
          description: "Telio handles court bookings by phone, asks for the sport, date and time, checks current availability in the booking system and confirms the reservation immediately. Tennis, badminton and squash bookings stay together in one clear calendar.",
          features: ["Real-time court availability for tennis, badminton and squash", "Automatic booking creation in the Telio reservation system", "Web and voice bookings together in one calendar", "Booking lookup and cancellation by phone"],
          callSample: [
            { role: "caller", text: "Dobrý deň, chcel by som si rezervovať bedmintonový kurt." },
            { role: "ai", text: "Dobrý deň! Na ktorý deň a čas si želáte rezerváciu?" },
            { role: "caller", text: "Na zajtra o 18:00 na jednu hodinu." },
            { role: "ai", text: "Kurt je voľný. Rezerváciu na zajtra o 18:00 som vám potvrdila." },
          ],
          color: "var(--cyan)",
        },
        {
          id: "taxi", emoji: "🚕", label: "Taxi service",
          title: "Instant dispatch, zero missed rides",
          description: "Telio collects pickup and dropoff in natural speech, recognizes streets according to google maps, calculates the route via Google Maps, and sends the driver a WhatsApp with everything needed.",
          features: ["Natural Slovak address recognition", "Google Maps distance & ETA calculation", "Instant WhatsApp / SMS to driver with nav link", "Full call transcript saved for every ride"],
          callSample: [
            { role: "caller", text: "Ahoj, potrebujem taxík od Tesca na stanicu." },
            { role: "ai", text: "Dobre! Vyzdvihnutie z Tesca, cieľ hlavná stanica — potvrdíte?" },
            { role: "caller", text: "Áno, presne." },
            { role: "ai", text: "Super, taxík je na ceste! Trasa 2.3 km, cca 6 minút." },
          ],
          color: "#7B61FF",
        },
        {
          id: "dental", emoji: "🦷", label: "Dental / Clinic",
          title: "Your virtual medical receptionist",
          description: "Telio triages incoming calls — routine check-ups, urgent pain, prescription refills — routes them appropriately, and books into your calendar without interrupting the doctor.",
          features: ["Intent detection: urgent vs. routine", "Appointment booking with doctor schedule", "Patient-friendly, calm Slovak voice", "Emergency call escalation to human staff"],
          callSample: [
            { role: "caller", text: "Volám kvôli bolesti zuba, je to veľmi nepríjemné." },
            { role: "ai", text: "Prepáčte, porozumiem. Máme voľný termín dnes o 14:30 — vyhovuje?" },
            { role: "caller", text: "Áno, ďakujem veľmi pekne." },
            { role: "ai", text: "Zapísala som vás. Uvidíme sa o 14:30, veľa zdravia!" },
          ],
          color: "#00D4FF",
        },
        {
          id: "pizza", emoji: "🍕", label: "Pizzeria / Delivery",
          title: "Autonomous order taking, every time",
          description: "Handles the full order flow — menu items, quantities, delivery address, payment preference — and sends the confirmed order directly to your kitchen display or WhatsApp.",
          features: ["Full menu conversation flow", "Address geocoding for delivery routing", "Order confirmation sent to kitchen/driver", "Upsell suggestions built-in"],
          callSample: [
            { role: "caller", text: "Dobrý deň, chcem si objednať pizzu Margherita, veľkú." },
            { role: "ai", text: "Výborná voľba! Doručiť alebo vyzdvihnúť? Aká je vaša adresa?" },
            { role: "caller", text: "Doručiť, Hlavná 5, Levoča." },
            { role: "ai", text: "Objednávka prijatá! Doručenie cca za 35 minút. Ďakujeme!" },
          ],
          color: "#FF6B35",
        },
        {
          id: "salon", emoji: "💈", label: "Salon / Spa",
          title: "Book while you style",
          description: "While your hands are busy, Telio handles bookings, reschedules, and cancellations — keeping your calendar full without interrupting your flow.",
          features: ["Service & stylist selection via voice", "Real-time slot availability", "Reminder calls / SMS (coming soon)", "Works in Slovak and English"],
          callSample: [
            { role: "caller", text: "Chcem si rezervovať strihanie vlasov na utorok." },
            { role: "ai", text: "Utorok máme voľné o 10:00 alebo o 14:00 — ktorý termín vám vyhovuje?" },
            { role: "caller", text: "O 10:00, prosím." },
            { role: "ai", text: "Zapísaná! Do videnia v utorok o 10:00." },
          ],
          color: "#FF61DC",
        },
      ],
    },
    features: {
      badge: "Features",
      h2a: "Your reliable partner,",
      h2b: "who handles everything for you.",
      sub: "",
      items: [
        { title: "Natural Slovak voice", description: 'Sounds like a real person — warm, professional, native Slovak.', badge: "" },
        { title: "Google Calendar sync", description: "Checks real-time availability and creates events automatically. OAuth2 secured, per-tenant calendar isolation.", badge: "" },
        { title: "Google Maps routing", description: "Geocodes spoken addresses in real time, calculates exact distance and ETA. Scoped to your service area.", badge: "" },
        { title: "WhatsApp & SMS dispatch", description: "Instant driver or staff notification. Includes pickup, dropoff, ETA, navigation link, and full call transcript.", badge: "" },
      ],
    },
    integrations: {
      sub: "Built on the most reliable APIs in the world",
      h2a: "Market-leading integrations,",
      h2b: "out of the box.",
      note: "All integrations are production-grade and battle-tested.",
      noteHighlight: "No demos.",
    },
    pricing: {
      badge: "Pricing",
      h2a: "Clear, transparent",
      h2b: "pricing.",
      sub: "No hidden fees. No per-call charges. Just one flat monthly price.",
      trialNote: "All plans include a",
      trialBold: "14-day free trial",
      trialEnd: ". No credit card required.",
      activationNote: "* One-time custom system activation fee from 49€",
      plans: [
        {
          name: "Starter",
          price: "50 €",
          priceSub: "/ month",
          description: "Perfect for single locations getting started with AI voice.",
          features: ["100 minutes included / month", "Rate 0.33€ / min after limit"],
          cta: "Try for free", highlighted: false, badge: null,
        },
        {
          name: "Business",
          price: "99 €",
          priceSub: "/ month",
          description: "For growing businesses needing more capacity and power.",
          features: ["300 minutes included / month", "Rate 0.23€ / min after limit", "Full analytics dashboard", "Confirmation via WhatsApp + SMS"],
          cta: "Try for free", highlighted: true, badge: "Most popular",
        },
        {
          name: "Enterprise",
          price: "400 €",
          priceSub: "/ month",
          description: "For chains, franchises, and platforms that need scale.",
          features: ["More than 1000 minutes", "Priority support", "Full analytics dashboard", "Custom integrations", "Onboarding & training"],
          cta: "Try for free", highlighted: false, badge: null,
        },
      ],
    },
    waitlist: {
      badge: "Beta v1.0 · Limited Slots",
      h2a: "Be among the first to automate",
      h2b: "your business.",
      sub: "Fill out our form and we'll contact you within 48 hours.",
      businessLabel: "Select business area",
      nameLabel: "Name",
      emailLabel: "Email",
      phoneLabel: "Phone number (optional)",
      messageLabel: "More information (optional)",
      messagePlaceholder: "Describe your business or needs...",
      placeholder: "your@email.com",
      cta: "Send",
      successTitle: "You're in!",
      successSub: "We've received your request. We'll contact you within 48 hours. Check your inbox.",
      businesses: ["Restaurant", "Taxi", "Dentist / Clinic", "Pizzeria", "Salon", "Other"],
      trust: ["14 days free", "Cancel anytime"],
    },
    footer: {
      tagline: "Your 24/7 AI voice agent for Slovak businesses. Never miss a customer call again.",
      status: "System operational · All services online",
      product: "Product",
      industries: "Industries",
      company: "Company",
      productLinks: ["Features", "Use cases", "Pricing", "Changelog"],
      industryLinks: ["Restaurant", "Taxi & Transport", "Healthcare", "Food delivery", "Salons"],
      companyLinks: ["About", "Privacy Policy", "Terms of Service", "Contact"],
      copyright: "© 2025 Telio. All rights reserved. Peťo & Kamil\u00A0♥",
    },
    privacy: {
      title: "Privacy Policy",
      lastUpdated: "Last updated: April 1st 2026",
      introduction: "This Privacy Policy explains how Telio processes personal data when you use our website (www.telio.sk), services, and AI voice solutions. Personal data refers to any information relating to an identifiable individual. We process personal data in accordance with the EU GDPR, the Slovak Act on Personal Data Protection, and other applicable laws.",
      sections: [
        {
          title: "1. Interpretation and Definitions",
          content: "The words of which the initial letter is capitalized have meanings defined under the following conditions. The following definitions shall have the same meaning regardless of whether they appear in singular or in plural.",
          subsections: [
            { title: "Account", text: "A unique account created for You to access our Service." },
            { title: "Company", text: "Refers to Telio." },
            { title: "Cookies", text: "Small files placed on Your device containing browsing history details." },
            { title: "Personal Data", text: "Information that relates to an identified or identifiable individual." },
            { title: "Service", text: "Refers to the Website and the Telio AI Platform." },
            { title: "Usage Data", text: "Data collected automatically, such as IP address and visit duration." }
          ]
        },
        {
          title: "2. Collecting and Using Your Personal Data",
          content: "We collect personal information such as email address, name, phone number, and usage data to provide and improve our Service. Usage data is collected automatically and may include IP addresses, browser types, and mobile device identifiers.",
        },
        {
          title: "3. Use of Your Personal Data",
          content: "The Company may use Personal Data to maintain our Service, manage Your Account, perform contracts, contact You with updates, and manage Your requests.",
        },
        {
          title: "4. Retention of Your Personal Data",
          content: "We will retain Your Personal Data only for as long as is necessary for the purposes set out in this Privacy Policy. We will retain and use Your Personal Data to the extent necessary to comply with our legal obligations.",
        },
        {
          title: "5. Transfer of Your Personal Data",
          content: "Your information may be processed at the Company's operating offices. Your consent to this Privacy Policy represents Your agreement to that transfer. We ensure an adequate level of data protection by relying on standard contractual clauses for international transfers.",
        },
        {
          title: "6. Security of Your Personal Data",
          content: "The security of Your Personal Data is important to Us, but remember that no method of transmission over the Internet is 100% secure. We strive to use commercially acceptable means to protect Your Personal Data.",
        },
        {
          title: "7. Your Rights",
          content: "You have the right to access, rectify, or erase your data. You may also object to processing or request data portability. To exercise these rights, contact us at info@telio.sk.",
        }
      ]
    },
    demoCall: {
      tryDemo: "Try Demo Call",
      connecting: "Connecting...",
      endCall: "End Call",
    },
    cookies: {
      title: "This website uses cookies",
      text: "We use cookies to collect and analyze information about site performance and usage, to provide social media features, and to enhance and customize content and advertisements. Cookies are categorized and you can decide which ones to allow.",
      accept: "Allow all",
      decline: "Decline all",
      more: "Customize",
    },
    dashboard: {
      adminOverview: "NTC Overview",
      adminSubtitle: "Management of all bookings and system statistics.",
      estimatedRevenue: "Estimated Revenue",
      activeToday: "Active Today",
      bookings: "bookings",
      courts: "courts",
      topCustomers: "Top 5 Customers",
      noData: "No data yet.",
      upcomingBookings: "Upcoming Bookings (All)",
      date: "Date",
      time: "Time",
      customer: "Customer",
      court: "Court",
      status: "Status",
      confirmed: "Confirmed",
      cancelled: "Cancelled",
      maintenance: "Maintenance",
      blockCourt: "Block Court (Maintenance)",
      logout: "Logout",
      adminAccess: "Admin Access",
      userOverview: "Your Overview",
      userSubtitle: "Management of your bookings and personal statistics.",
      playedThisMonth: "Played this month",
      hours: "hours",
      yourBookings: "Your Bookings",
      totalBookings: "total bookings",
      cancel: "Cancel",
      noUpcoming: "No upcoming bookings in the system.",
      noActive: "You have no active bookings.",
      noPast: "No past bookings.",
      bookingHistory: "Booking History",
      myBookings: "My Bookings"
    },
  },

  sk: {
    nav: {
      howItWorks: "Ako to funguje",
      aboutTelio: "O Telio",
      useCases: "Možnosti použitia",
      features: "Funkcie",
      pricing: "Cenník",
      about: "O nás",
      cta: "Získať prístup",
    },
    aboutUs: {
      badge: "O nás",
      h2a: "Kto stojí za",
      h2b: "Telio",
      cartesiaSupport: "Vývoj hlasovej AI a asistenta Telio je podporený programom Cartesia Startups a grantom Google\u00A0for\u00A0Startups.",
      kamil: {
        name: "Kamil",
        role: "Spoluzakladateľ & AI Architekt",
        description: "Kamil je spoluzakladateľ a AI architekt Telio. Zodpovedá za technologickú víziu produktu, návrh AI agentov, backend architektúru a prepájanie voice technológií s reálnymi firemnými procesmi. Jeho cieľom je budovať škálovateľné a spoľahlivé AI riešenia pripravené na nasadenie v reálnych prevádzkach.",
        linkedin: "https://www.linkedin.com/in/kamil-bartko-3b4945400"
      },
      peto: {
        name: "Peťo",
        role: "Spoluzakladateľ & Product Lead",
        description: "Peťo je spoluzakladateľ a Product Lead Telio. Zodpovedá za produktovú víziu, používateľskú skúsenosť, analytiku a prepájanie potrieb zákazníkov s technologickými možnosťami produktu. Zameriava sa na to, aby Telio riešilo konkrétne biznis problémy a prinášalo firmám merateľnú hodnotu.",
        linkedin: "https://www.linkedin.com/in/peter-kalavsky-9ab56186"
      }
    },
    aboutTelio: {
      badge: "O Telio",
      title: "Slovenský AI Startup",
      text: "Telio vzniklo v novembri 2025 ako projekt dvoch spoluzakladateľov, ktorí prepájajú AI technológie, produktové myslenie a reálne potreby firiem. Od začiatku sme sa zamerali na budovanie praktického AI riešenia pre prevádzky, ktoré denne riešia hovory, objednávky, rezervácie a ďalšiu zákaznícku komunikáciu. Postupne sme Telio rozvinuli od pôvodnej myšlienky k funkčnému produktu s AI hlasovým asistentom, chatbotom, analytikou, cenníkom a konkrétnymi scenármi využitia pre firmy. Telio budujeme ako praktický nástroj pre firmy, ktoré chcú automatizovať komunikáciu a získať lepší prehľad o svojej prevádzke."
    },
    hero: {
      badge: "Telio is online",
      h1a: "Váš biznis",
      h1b: "nezaspí nikdy.",
      sub: "Telio je váš hlasový asistent 24/7. Zdvihne každý hovor, hovorí prirodzene po slovensky a v iných jazykoch, rezervuje termíny, dispečuje taxíky — a nikdy si nevezme voľno.",
      cta1: "Získať prístup →",
      cta2: "Zistiť viac",
      statResponse: "Čas odozvy",
      statAvail: "Vždy k dispozícii",
      statCalls: "Zodpovedané hovory",
      statLang: "Jazyky",
      live: "LIVE",
      events: [
        { emoji: "📅", text: "Stôl pre štyri osoby — rezervovaný", time: "práve teraz" },
        { emoji: "🚕", text: "Taxi do Tesca — odoslané", time: "pred 2s" },
        { emoji: "🦷", text: "Termín potvrdený", time: "pred 15s" },
        { emoji: "📅", text: "Stôl pre dvoch — rezervovaný", time: "pred 32s" },
        { emoji: "🚕", text: "Taxi do nemocnice — odoslané", time: "pred 1m" },
      ],
      scroll: "scroll",
      assistantLabel: "Zavolaj nášmu AI asistentovi priamo z webu",
      pizzeriaLabel: "Vyskúšaj demo verziu ako by fungoval Telio pri objednaní pizze.",
      assistantCta: "Telio Asistent",
    },
    stats: [
      { value: "< 2s", label: "Priemerný čas odozvy", sub: "Od zvonenia po prvé slovo" },
      { value: "24/7", label: "Vždy k dispozícii", sub: "Žiadne prestávky ani dni voľna" },
      { value: "100%", label: "Zodpovedané hovory", sub: "Nulová strata zákazníkov" },
      { value: "∞", label: "Typy prevádzok", sub: "Jedna platforma, všetky odvetvia" },
    ],
    howItWorks: {
      badge: "Ako to funguje",
      h2a: "Od zvonenia k vybaveniu",
      h2b: "za pár sekúnd.",
      steps: [
        {
          number: "01",
          title: "Zákazník zavolá na Vaše číslo",
          description: "Hovor bude hneď presmerovaný na Telio. Telio zdvihne okamžite — žiadne čakanie, žiadna hlasová schránka. Privíta volajúceho v mene vašej prevádzky, presne ako skutočná recepčná.",
          detail: "",
        },
        {
          number: "02",
          title: "Telio rozumie a odpovedá",
          description: "Prirodzený rozhovor poháňaný najnovšími AI technológiami. Telio pochopí zámer, pýta sa doplňujúce otázky, overuje dostupnosť a vykoná akciu — všetko v reálnom čase.",
          detail: "",
        },
        {
          number: "03",
          title: "Dostanete okamžité upozornenia",
          description: "WhatsApp správa vodičovi. Vytvorená udalosť v kalendári. Potvrdená rezervácia. Všetko zdokumentované — nulová námaha z vašej strany.",
          detail: "",
        },
      ],
      step: "KROK",
    },
    useCases: {
      badge: "Možnosti použitia",
      h2a: "Jeden AI agent.",
      h2b: "Akákoľvek prevádzka.",
            actionLine: "Akcia dokončená · Rezervačný systém aktualizovaný",
      liveLabel: "TELIO · SIMULÁCIA ŽIVÉHO HOVORU",
      cases: [
                {
          id: "sports-center", emoji: "🎾", label: "Tenisové centrum",
          title: "Rezervácie kurtov bez čakania na linke",
          description: "Telio vybaví telefonické rezervácie kurtov, opýta sa na šport, dátum a čas, overí aktuálnu dostupnosť priamo v rezervačnom systéme a rezerváciu okamžite potvrdí. Tenis, bedminton aj squash zostávajú spolu v jednom prehľadnom kalendári.",
          features: ["Dostupnosť tenisových, bedmintonových a squashových kurtov v reálnom čase", "Automatické vytvorenie rezervácie v systéme Telio", "Webové aj hlasové rezervácie spolu v jednom kalendári", "Vyhľadanie a zrušenie rezervácie cez telefón"],
          callSample: [
            { role: "caller", text: "Dobrý deň, chcel by som si rezervovať bedmintonový kurt." },
            { role: "ai", text: "Dobrý deň! Na ktorý deň a čas si želáte rezerváciu?" },
            { role: "caller", text: "Na zajtra o 18:00 na jednu hodinu." },
            { role: "ai", text: "Kurt je voľný. Rezerváciu na zajtra o 18:00 som vám potvrdila." },
          ],
                    color: "var(--cyan)",
        },
        {
          id: "taxi", emoji: "🚕", label: "Taxislužba",
          title: "Okamžitý dispečing, nula zmeškaných jázd",
          description: "Telio zozbiera adresu vyzdvihnutia a cieľ v prirodzenej reči, rozpozná ulice podľa google máp, vypočíta trasu cez Google Maps a pošle vodičovi WhatsApp so všetkými informáciami.",
          features: ["Rozpoznávanie slovenských adries v prirodzenej reči", "Výpočet vzdialenosti a ETA cez Google Maps", "Okamžitý WhatsApp / SMS vodičovi s navigačným odkazom", "Zápis kompletného prepisu hovoru pre každú jazdu"],
          callSample: [
            { role: "caller", text: "Ahoj, potrebujem taxík od Tesca na stanicu." },
            { role: "ai", text: "Dobre! Vyzdvihnutie z Tesca, cieľ hlavná stanica — potvrdíte?" },
            { role: "caller", text: "Áno, presne." },
            { role: "ai", text: "Super, taxík je na ceste! Trasa 2,3 km, cca 6 minút." },
          ],
          color: "#7B61FF",
        },
        {
          id: "dental", emoji: "🦷", label: "Zubár / Klinika",
          title: "Vaša virtuálna zdravotná sestra",
          description: "Telio stráži prichádzajúce hovory — bežné prehliadky, akútna bolesť, predpisy — správne ich presmeruje a zarezervuje termín v kalendári bez toho, aby rušil lekára.",
          features: ["Detekcia zámeru: urgentné vs. bežné", "Rezervácia termínu podľa rozvrhu lekára", "Príjemný hlas", "Presmerovanie urgentných hovorov na živý personál"],
          callSample: [
            { role: "caller", text: "Volám kvôli bolesti zuba, je to veľmi nepríjemné." },
            { role: "ai", text: "Jasné, rozumiem. V prípade akútnej bolesti je možné navštíviť našu ambulanciu kedykoľvek počas otváracích hodín." },
            { role: "caller", text: "Áno, ďakujem veľmi pekne." },
            { role: "ai", text: "Rado sa stalo!" },
          ],
          color: "#00D4FF",
        },
        {
          id: "pizza", emoji: "🍕", label: "Pizzeria / Rozvoz",
          title: "Autonómne prijímanie objednávok",
          description: "Zvládne celý tok objednávky — položky z menu, množstvá, adresa doručenia, spôsob platby — a potvrdenie pošle priamo na váš kuchynský displej alebo WhatsApp.",
          features: ["Kompletný konverzačný tok objednávky", "Geokódovanie adresy pre plánovanie dovozu", "Potvrdenie objednávky odoslané do kuchyne / vodičovi", "Vstavaná funkcia na odporúčanie doplnkov"],
          callSample: [
            { role: "caller", text: "Dobrý deň, chcem si objednať pizzu Margherita, veľkú." },
            { role: "ai", text: "Výborná voľba! Na akú adresu by som to mal doručiť?" },
            { role: "caller", text: "Na Hlavnú 5, Levoča." },
            { role: "ai", text: "Objednávka prijatá! Doručenie cca za 35 minút. Ďakujeme!" },
          ],
          color: "#FF6B35",
        },
        {
          id: "salon", emoji: "💈", label: "Kadernícky salón",
          title: "Rezervujte, kým striháte",
          description: "Kým máte ruky plné práce, Telio vybavuje rezervácie, presúvanie termínov a storná — Váš kalendár zostane plný bez prerušenia vášho toku.",
          features: ["Výber služby a kaderníka hlasom", "Dostupnosť termínov v reálnom čase", "Pripomienky cez hovor / SMS (čoskoro)", "Funguje po slovensky aj anglicky"],
          callSample: [
            { role: "caller", text: "Chcem si rezervovať strihanie vlasov na utorok." },
            { role: "ai", text: "Utorok máme voľné o 10:00 alebo o 14:00 — ktorý termín vám vyhovuje?" },
            { role: "caller", text: "O 10:00, prosím." },
            { role: "ai", text: "Zapísaná! Do videnia v utorok o 10:00." },
          ],
          color: "#FF61DC",
        },
      ],
    },
    features: {
      badge: "Funkcie",
      h2a: "Váš spoľahlivý partner,",
      h2b: "ktorý vybaví všetko za vás.",
      sub: "",
      items: [
        { title: "Prirodzený hlas", description: 'Znie ako skutočný človek — priateľský, profesionálny.', badge: "" },
        { title: "Synchronizácia s Google Kalendárom", description: "Overuje dostupnosť v reálnom čase a automaticky vytvára udalosti. Vlastný kalendár pre každú prevádzku.", badge: "" },
        { title: "Smerovanie cez Google Maps", description: "Geokóduje hovorené adresy v reálnom čase, vypočíta presnú vzdialenosť a ETA. Ohraničené na vašu servisnú oblasť.", badge: "" },
        { title: "Dispečing cez WhatsApp a SMS", description: "Okamžité upozornenie vodičovi alebo personálu. Obsahuje miesto vyzdvihnutia, cieľ, ETA, navigačný odkaz a prepis hovoru.", badge: "" },
      ],
    },
    integrations: {
      sub: "Postavené na najspoľahlivejších technológiách sveta",
      h2a: "Jednotky na trhu,",
      h2b: "implementované v jednom balíku.",
      note: "Všetky integrácie sú produkčné a overené v praxi.",
      noteHighlight: "Žiadne demá.",
    },
    pricing: {
      badge: "Cenník",
      h2a: "Prehľadný, transparentný",
      h2b: "cenník.",
      sub: "Žiadne skryté poplatky. Žiadne účtovanie za hovor. Jeden paušálny mesačný poplatok.",
      trialNote: "Všetky plány zahŕňajú",
      trialBold: "14-dňovú skúšobnú dobu zdarma",
      trialEnd: ". Platobná karta nie je potrebná.",
      activationNote: "* Jednorazový aktivačný poplatok systému na mieru od 49€",
      plans: [
        {
          name: "Starter",
          price: "50 €",
          priceSub: "/ mesiac",
          description: "Ideálne pre začínajúcich podnikateľov a jednotlivcov.",
          features: ["100 minút v cene / mesiac", "Cena 0,33€ / min po prevolaní"],
          cta: "Vyskúšať zdarma", highlighted: false, badge: null,
        },
        {
          name: "Business",
          price: "99 €",
          priceSub: "/ mesiac",
          description: "Pre rastúce prevádzky, ktoré potrebujú väčší výkon.",
          features: ["300 minút v cene / mesiac", "Cena 0,23€ / min po prevolaní", "Kompletný analytický dashboard", "Potvrdenie cez WhatsApp + SMS"],
          cta: "Vyskúšať zdarma", highlighted: true, badge: "Najpopulárnejší",
        },
        {
          name: "Enterprise",
          price: "400 €",
          priceSub: "/ mesiac",
          description: "Pre siete, franšízy a platformy, ktoré potrebujú škálovanie.",
          features: ["Viac ako 1000 minút", "Prioritná podpora", "Kompletný analytický dashboard", "Vlastné integrácie", "Onboarding a školenie"],
          cta: "Vyskúšať zdarma", highlighted: false, badge: null,
        },
      ],
    },
    waitlist: {
      badge: "Beta verzia 1.0 · Obmedzený počet miest",
      h2a: "Buďte medzi prvými, ktorí automatizujú",
      h2b: "svoju prevádzku.",
      sub: "Vyplňte náš formulár a my Vás budeme kontaktovať do 48 hodín.",
      businessLabel: "Vyberte oblasť podnikania",
      nameLabel: "Meno",
      emailLabel: "Email",
      phoneLabel: "Tel. číslo (voliteľné)",
      messageLabel: "Viac informácií (voliteľné)",
      messagePlaceholder: "Opíšte svoj biznis alebo potreby...",
      placeholder: "vas@email.sk",
      cta: "Odoslať",
      successTitle: "Máme to!",
      successSub: "Vašu požiadavku sme prijali. Budeme Vás kontaktovať do 48 hodín na uvedený email.",
      businesses: ["Reštaurácia", "Taxi", "Zubár / Klinika", "Pizzeria", "Salón", "Iné"],
      trust: ["14 dní zadarmo", "Zrušenie kedykoľvek"],
    },
    footer: {
      tagline: "Váš AI hlasový agent 24/7, s ktorým už nikdy nestratíte žiadneho zákazníka!",
      status: "Systém funguje · Všetky služby online",
      product: "Produkt",
      industries: "Odvetvia",
      company: "Spoločnosť",
      productLinks: ["Funkcie", "Možnosti použitia", "Cenník", "Zmeny"],
      industryLinks: ["Reštaurácia", "Taxi & doprava", "Zdravotníctvo", "Rozvoz jedla", "Salóny"],
      companyLinks: ["O nás", "Ochrana súkromia", "Podmienky služby", "Kontakt"],
      copyright: "© 2025 Telio. Všetky práva vyhradené. Peťo & Kamil\u00A0♥",
    },
    privacy: {
      title: "Ochrana osobných údajov",
      lastUpdated: "Posledná aktualizácia: 1. apríla 2026",
      introduction: "Tieto zásady ochrany osobných údajov vysvetľujú, ako Telio  spracúva osobné údaje, keď používate našu webovú stránku (www.telio.sk), služby a hlasové AI riešenia. Osobné údaje sú akékoľvek informácie týkajúce sa identifikovateľnej osoby. Osobné údaje spracúvame v súlade s nariadením EÚ GDPR, slovenským zákonom o ochrane osobných údajov a ďalšími platnými právnymi predpismi.",
      sections: [
        {
          title: "1. Výklad a definície",
          content: "Slová s veľkým začiatočným písmenom majú význam definovaný za nasledujúcich podmienok. Nasledujúce definície majú rovnaký význam bez ohľadu na to, či sa vyskytujú v jednotnom alebo množnom čísle.",
          subsections: [
            { title: "Účet", text: "Jedinečný účet vytvorený pre Vás na prístup k našej Službe." },
            { title: "Spoločnosť", text: "Vzťahuje sa na Telio" },
            { title: "Cookies", text: "Malé súbory umiestnené vo Vašom zariadení obsahujúce podrobnosti o histórii prehliadania." },
            { title: "Osobné údaje", text: "Informácie, ktoré sa vzťahujú na identifikovanú alebo identifikovateľnú osobu." },
            { title: "Služba", text: "Vzťahuje sa na Webovú stránku a platformu Telio AI." },
            { title: "Údaje o používaní", text: "Údaje zhromažďované automaticky, ako je IP adresa a dĺžka návštevy." }
          ]
        },
        {
          title: "2. Zhromažďovanie a používanie Vašich osobných údajov",
          content: "Zhromažďujeme osobné údaje, ako je e-mailová adresa, meno, telefónne číslo a údaje o používaní, s cieľom poskytovať a zlepšovať našu Službu. Údaje o používaní sa zhromažďujú automaticky a môžu zahŕňať IP adresy, typy prehliadačov a identifikátory mobilných zariadení.",
        },
        {
          title: "3. Používanie Vašich osobných údajov",
          content: "Spoločnosť môže využívať osobné údaje na údržbu našej Služby, správu Vášho Účtu, plnenie zmlúv, informovanie o aktualizáciách a správu Vašich žiadostí.",
        },
        {
          title: "4. Uchovávanie Vašich osobných údajov",
          content: "Vaše osobné údaje budeme uchovávať len po dobu nevyhnutnú na účely stanovené v týchto zásadách. Vaše osobné údaje budeme uchovávať a používať v rozsahu nevyhnutnom na splnenie našich zákonných povinností.",
        },
        {
          title: "5. Prenos Vašich osobných údajov",
          content: "Vaše informácie môžu byť spracúvané v prevádzkových priestoroch Spoločnosti. Váš súhlas s týmito zásadami predstavuje Váš súhlas s týmto prenosom. Zabezpečujeme primeranú úroveň ochrany údajov spoliehaním sa na štandardné zmluvné doložky pri medzinárodných prenosoch.",
        },
        {
          title: "6. Bezpečnosť Vašich osobných údajov",
          content: "Bezpečnosť Vašich osobných údajov je pre nás dôležitá, ale pamätajte, že žiadny spôsob prenosu cez internet nie je 100% bezpečný. Snažíme sa používať komerčne prijateľné prostriedky na ochranu Vašich osobných údajov.",
        },
        {
          title: "7. Vaše práva",
          content: "Máte právo na prístup k svojim údajom, ich opravu alebo vymazanie. Môžete tiež namietať proti spracovaniu alebo požiadať o prenosnosť údajov. Na uplatnenie týchto práv nás kontaktujte na info@telio.sk.",
        }
      ]
    },
    demoCall: {
      tryDemo: "Vyskúšať Demo Hovor",
      connecting: "Pripájam...",
      endCall: "Ukončiť hovor",
    },
    cookies: {
      title: "Táto webstránka používa súbory cookies",
      text: "Súbory cookie používame na zhromažďovanie a analýzu informácií o výkone a používaní stránok, na poskytovanie funkcií sociálnych médií a na vylepšenie a prispôsobenie obsahu a reklám. Cookies sú kategorizované a viete sa rozhodnúť, ktorú z nich povolíte.",
      accept: "Povoliť všetko",
      decline: "Odmietnuť všetko",
      more: "Prispôsobiť",
    },
    dashboard: {
      adminOverview: "Prehľad NTC",
      adminSubtitle: "Správa všetkých rezervácií a systémové štatistiky.",
      estimatedRevenue: "Odhadované Tržby",
      activeToday: "Dnes Aktívne",
      bookings: "rezervácie",
      courts: "kurtov",
      topCustomers: "Top 5 Zákazníkov",
      noData: "Zatiaľ žiadne dáta.",
      upcomingBookings: "Nadchádzajúce rezervácie (Všetci)",
      date: "Dátum",
      time: "Čas",
      customer: "Zákazník",
      court: "Kurt",
      status: "Stav",
      confirmed: "Potvrdené",
      cancelled: "Zrušené",
      maintenance: "Údržba",
      blockCourt: "Zablokovať kurt (Údržba)",
      logout: "Odhlásiť sa",
      adminAccess: "Admin Prístup",
      userOverview: "Tvoj Prehľad",
      userSubtitle: "Správa tvojich rezervácií a osobná štatistika.",
      playedThisMonth: "Odohrané tento mesiac",
      hours: "hodín",
      yourBookings: "Tvoje Rezervácie",
      totalBookings: "rezervácií celkovo",
      cancel: "Zrušiť",
      noUpcoming: "Žiadne nadchádzajúce rezervácie v systéme.",
      noActive: "Nemáš žiadne aktívne rezervácie.",
      noPast: "Žiadne predošlé rezervácie.",
      bookingHistory: "História rezervácií",
      myBookings: "Moje Rezervácie"
    },
  },
} as const;

// Use a loose type so both SK and EN strings are accepted
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Translations = any;

interface LangContextType {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Translations;
}

const LangContext = createContext<LangContextType>({
  lang: "sk",
  setLang: () => { },
  t: translations.sk,
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>("sk");
  return (
    <LangContext.Provider value={{ lang, setLang, t: translations[lang] }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
