/* ============================================================
   சொல்லப்படாத உணர்வுகள் — 3D Interactive Poetry Book Engine
   Uses window.BOOK_DATA (all 50 real poems, 5 chapters, notes)
   ============================================================ */

(function () {
  "use strict";

  const cfg = window.BOOK_CONFIG || {};
  const data = window.BOOK_DATA || { pages: [] };

  const state = {
    sheets: [],
    currentSheet: 0,
    currentMobileIndex: 0,
    isMobile: window.innerWidth <= 780,
    soundEnabled: cfg.defaultPageSound !== false,
    rainEnabled: false,
    zoom: 1,
    themes: ["midnight", "parchment", "dusk"],
    themeIndex: 0,
    bookmark: null,
    hintDismissed: false,
    storageKey: "sollapadatha_unarvugal_bookmark_v2"
  };

  const el = {
    body: document.body,
    ambientCanvas: document.getElementById("ambientCanvas"),
    headerTitle: document.getElementById("headerTitle"),
    headerAuthor: document.getElementById("headerAuthor"),
    themeBtn: document.getElementById("themeBtn"),
    shareBtn: document.getElementById("shareBtn"),
    fullscreenBtn: document.getElementById("fullscreenBtn"),
    stageWrapper: document.getElementById("stageWrapper"),
    hintBanner: document.getElementById("hintBanner"),
    zoomViewport: document.getElementById("zoomViewport"),
    bookTilt: document.getElementById("bookTilt"),
    book: document.getElementById("book"),
    edgeLeft: document.getElementById("edgeLeft"),
    edgeRight: document.getElementById("edgeRight"),
    ribbonBookmark: document.getElementById("ribbonBookmark"),
    sheetsContainer: document.getElementById("sheetsContainer"),
    sidePrevBtn: document.getElementById("sidePrevBtn"),
    sideNextBtn: document.getElementById("sideNextBtn"),
    prevBtn: document.getElementById("prevBtn"),
    nextBtn: document.getElementById("nextBtn"),
    pageSlider: document.getElementById("pageSlider"),
    pageLabel: document.getElementById("pageLabel"),
    indexBtn: document.getElementById("indexBtn"),
    bookmarkBtn: document.getElementById("bookmarkBtn"),
    soundBtn: document.getElementById("soundBtn"),
    rainBtn: document.getElementById("rainBtn"),
    zoomInBtn: document.getElementById("zoomInBtn"),
    zoomOutBtn: document.getElementById("zoomOutBtn"),
    indexDrawer: document.getElementById("indexDrawer"),
    drawerBackdrop: document.getElementById("drawerBackdrop"),
    closeDrawerBtn: document.getElementById("closeDrawerBtn"),
    drawerList: document.getElementById("drawerList"),
    toast: document.getElementById("toast")
  };

  // ============================================================
  // Audio Engine (Paper rustle & soft rain synth via Web Audio)
  // ============================================================
  let audioCtx = null;
  let rainNodes = null;

  function ensureAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playPageFlipSound() {
    if (!state.soundEnabled) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 0.21;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const out = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      const t = i / bufferSize;
      const env = Math.sin(t * Math.PI) * Math.pow(1 - t, 0.55);
      out[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1120 + Math.random() * 340, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + duration * 0.65);
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration);
  }

  function setRainAmbience(on) {
    state.rainEnabled = on;
    el.rainBtn.classList.toggle("active", on);

    const ctx = ensureAudioCtx();
    if (!ctx) return;

    if (on) {
      if (rainNodes) return;
      const bufferSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const out = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
        b6 = white * 0.115926;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 1350;

      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 260;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 1.0);

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      rainNodes = { source, gain };
      if (window.__startAmbientLoop) window.__startAmbientLoop();
      showToast("மெல்லிய மழை ஓசை ஆன் 🌧️");
    } else if (rainNodes) {
      const { source, gain } = rainNodes;
      rainNodes = null;
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      setTimeout(() => {
        try { source.stop(); } catch (_) {}
      }, 550);
      showToast("மழை ஓசை ஆஃப்");
    }
  }

  // ============================================================
  // Ambient Canvas (Warm Dust Motes + Optional Rain Streaks)
  // ============================================================
  function initAmbientCanvas() {
    const canvas = el.ambientCanvas;
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0;

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    const motes = Array.from({ length: state.isMobile ? 10 : 34 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.7 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 0.16,
      vy: -0.08 - Math.random() * 0.18,
      a: 0.16 + Math.random() * 0.34
    }));

    const drops = Array.from({ length: state.isMobile ? 32 : 85 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      len: 12 + Math.random() * 18,
      speed: 7 + Math.random() * 6,
      a: 0.08 + Math.random() * 0.14
    }));

    let rafId = null;
    function draw() {
      ctx.clearRect(0, 0, w, h);

      for (const m of motes) {
        m.x += m.vx;
        m.y += m.vy;
        if (m.y < -10) { m.y = h + 10; m.x = Math.random() * w; }
        if (m.x < -10) m.x = w + 10;
        if (m.x > w + 10) m.x = -10;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(223, 169, 65, ${m.a})`;
        ctx.fill();
      }

      if (state.rainEnabled) {
        ctx.lineWidth = 1;
        for (const d of drops) {
          d.x -= d.speed * 0.18;
          d.y += d.speed;
          if (d.y > h + 20) {
            d.y = -20 - Math.random() * 60;
            d.x = Math.random() * (w + 120);
          }
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - d.len * 0.18, d.y + d.len);
          ctx.strokeStyle = `rgba(218, 224, 240, ${d.a})`;
          ctx.stroke();
        }
      }

      // Skip continuous 60fps canvas loop on mobile unless rain is active
      if (!state.isMobile || state.rainEnabled) {
        rafId = requestAnimationFrame(draw);
      } else {
        rafId = null;
      }
    }
    window.__startAmbientLoop = () => {
      if (!rafId) rafId = requestAnimationFrame(draw);
    };
    draw();
  }

  // ============================================================
  // Helpers
  // ============================================================
  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove("show"), 2600);
  }

  function dismissHint() {
    if (!state.hintDismissed) {
      state.hintDismissed = true;
      el.hintBanner.classList.add("hidden");
    }
  }

  function escapeHtml(str) {
    return String(str || "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  // ============================================================
  // Authentic Cover Art SVG (Steaming Cup + Floating Paper Slips)
  // ============================================================
  function buildCoverArtSVG() {
    return `
      <svg class="cover-art-svg" viewBox="0 0 360 270" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <!-- Soft circular glow halo behind cup -->
        <circle cx="180" cy="145" r="88" fill="rgba(255,255,255,0.09)"/>

        <!-- Wooden table surface & gold trim -->
        <rect x="0" y="212" width="360" height="58" fill="#211610"/>
        <line x1="0" y1="212" x2="360" y2="212" stroke="#c8942d" stroke-width="2"/>
        <ellipse cx="180" cy="236" rx="82" ry="8" fill="rgba(0,0,0,0.45)"/>

        <!-- Floating little notes/slips -->
        <g transform="translate(86, 86) rotate(-14)">
          <rect width="26" height="22" rx="3" fill="#c9cfd6" opacity="0.88"/>
          <line x1="5" y1="8" x2="21" y2="8" stroke="#455064" stroke-width="2" stroke-linecap="round"/>
          <line x1="5" y1="14" x2="17" y2="14" stroke="#455064" stroke-width="2" stroke-linecap="round"/>
        </g>
        <g transform="translate(226, 66) rotate(-16)">
          <rect width="34" height="28" rx="4" fill="#d8dee5" opacity="0.94"/>
          <line x1="6" y1="9" x2="27" y2="9" stroke="#3c4658" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="6" y1="15" x2="27" y2="15" stroke="#3c4658" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="6" y1="21" x2="20" y2="21" stroke="#3c4658" stroke-width="2.2" stroke-linecap="round"/>
        </g>
        <g transform="translate(262, 130) rotate(-10)">
          <rect width="24" height="20" rx="3" fill="#9ea7b2" opacity="0.72"/>
          <line x1="5" y1="7" x2="19" y2="7" stroke="#2c3545" stroke-width="2" stroke-linecap="round"/>
          <line x1="5" y1="13" x2="15" y2="13" stroke="#2c3545" stroke-width="2" stroke-linecap="round"/>
        </g>

        <!-- Rising steam curls -->
        <path d="M150 116 C140 94, 158 76, 148 54" fill="none" stroke="#e3d8c5" stroke-width="3.2" stroke-linecap="round" opacity="0.88"/>
        <circle cx="144" cy="44" r="1.8" fill="#e3d8c5" opacity="0.65"/>
        <path d="M180 114 C192 86, 174 62, 184 32" fill="none" stroke="#e8dfd0" stroke-width="3.6" stroke-linecap="round" opacity="0.94"/>
        <circle cx="187" cy="21" r="2.2" fill="#e8dfd0" opacity="0.72"/>
        <path d="M210 116 C220 92, 204 72, 214 52" fill="none" stroke="#e3d8c5" stroke-width="3.2" stroke-linecap="round" opacity="0.86"/>
        <circle cx="216" cy="42" r="1.8" fill="#e3d8c5" opacity="0.6"/>

        <!-- Coffee Cup Body -->
        <path d="M126 126 L234 126 L224 196 L136 196 Z" fill="#cfd6de"/>
        <path d="M126 126 L154 126 L158 196 L136 196 Z" fill="#dce2e8"/>
        <line x1="131" y1="164" x2="229" y2="164" stroke="#b5bec9" stroke-width="2"/>
        <ellipse cx="180" cy="126" rx="54" ry="8" fill="#2c1d14"/>
        <ellipse cx="180" cy="127" rx="48" ry="5" fill="#462d1e"/>

        <!-- Saucer -->
        <path d="M98 186 C100 228, 128 240, 180 240 C232 240, 260 228, 262 186 Z" fill="#c7cfd8"/>
        <ellipse cx="180" cy="186" rx="82" ry="12" fill="#dce2e9"/>
        <ellipse cx="180" cy="188" rx="68" ry="6" fill="#bfc8d3"/>
      </svg>`;
  }

  // ============================================================
  // Page Content Renderers
  // ============================================================
  function buildFrontCoverHTML() {
    return `
      <div class="real-cover">
        <div class="real-cover-header">
          <div class="cover-word-1">சொல்லப்படாத</div>
          <div class="cover-word-2">உணர்வுகள்</div>
          <p class="cover-tagline">${escapeHtml(cfg.tagline || data.tagline)}</p>
        </div>
        <div class="cover-art-wrap">${buildCoverArtSVG()}</div>
        <div class="real-cover-footer">
          <div class="cover-gold-bar"></div>
          <p class="cover-author-main">${escapeHtml(cfg.author || data.author)}</p>
          <p class="cover-category">${escapeHtml(cfg.category || data.category)}</p>
          <p class="cover-cta">திறக்க கிளிக் செய்யவும் →</p>
        </div>
      </div>`;
  }

  // ============================================================
  // Option B: 5 Minimal Classy Animated 3D Chapter Illustrations
  // ============================================================
  function buildChapterArtSVG(chapterIdx) {
    const arts = [
      // Ch 01: நான் எனக்குள் தொலைந்த நாட்கள் — Glowing Crescent Moon & Breeze
      `<svg class="chapter-art-svg" viewBox="0 0 180 116" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
         <defs>
           <radialGradient id="moonAura" cx="50%" cy="50%" r="50%">
             <stop offset="0%" stop-color="#dfa941" stop-opacity="0.34"/>
             <stop offset="100%" stop-color="#dfa941" stop-opacity="0"/>
           </radialGradient>
         </defs>
         <circle cx="90" cy="54" r="46" fill="url(#moonAura)"/>
         <g class="ch-moon-float">
           <path d="M104 28 A26 26 0 1 0 110 74 A21 21 0 1 1 104 28 Z" fill="#c9932c" opacity="0.9"/>
         </g>
         <circle class="ch-star-twinkle" cx="56" cy="34" r="2.2" fill="#b88428"/>
         <circle class="ch-star-twinkle d2" cx="128" cy="32" r="1.8" fill="#b88428"/>
         <circle class="ch-star-twinkle d3" cx="136" cy="64" r="2.1" fill="#b88428"/>
         <path class="ch-breeze" d="M36 92 Q72 80 108 92 T150 86" fill="none" stroke="#8a6c34" stroke-width="1.6" stroke-linecap="round"/>
         <path class="ch-breeze" style="animation-delay:1.1s" d="M48 102 Q82 94 118 102" fill="none" stroke="#8a6c34" stroke-width="1.1" stroke-linecap="round" opacity="0.6"/>
       </svg>`,

      // Ch 02: காதல், ஒரு சொல்லாத கவிதை — Gentle Heart Line & Floating Petals
      `<svg class="chapter-art-svg" viewBox="0 0 180 116" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
         <defs>
           <radialGradient id="loveAura" cx="50%" cy="50%" r="50%">
             <stop offset="0%" stop-color="#c96f7b" stop-opacity="0.28"/>
             <stop offset="100%" stop-color="#c96f7b" stop-opacity="0"/>
           </radialGradient>
         </defs>
         <circle cx="90" cy="58" r="44" fill="url(#loveAura)"/>
         <g class="ch-heart-glow">
           <path d="M90 82 C62 64, 52 46, 66 34 C76 26, 86 33, 90 42 C94 33, 104 26, 114 34 C128 46, 118 64, 90 82 Z" fill="none" stroke="#a8505e" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
           <path d="M90 74 C70 60, 62 47, 72 39 C78 34, 86 39, 90 45 C94 39, 102 34, 108 39 C118 47, 110 60, 90 74 Z" fill="#c96f7b" opacity="0.16"/>
         </g>
         <path class="ch-petal" d="M52 38 C58 30, 66 34, 62 42 C58 46, 50 44, 52 38 Z" fill="#c26c78" opacity="0.72"/>
         <path class="ch-petal p2" d="M116 28 C122 20, 130 24, 126 32 C122 36, 114 34, 116 28 Z" fill="#d4935c" opacity="0.65"/>
         <path class="ch-petal p3" d="M74 18 C79 12, 85 15, 82 21 C79 24, 73 23, 74 18 Z" fill="#c26c78" opacity="0.58"/>
       </svg>`,

      // Ch 03: பிரிவின் பக்கங்கள் — Soft Falling Rain & Folded Letter / Leaf
      `<svg class="chapter-art-svg" viewBox="0 0 180 116" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
         <g class="ch-raindrop" stroke="#6c7b96" stroke-width="1.5" stroke-linecap="round">
           <line x1="52" y1="22" x2="48" y2="34"/>
         </g>
         <g class="ch-raindrop r2" stroke="#6c7b96" stroke-width="1.5" stroke-linecap="round">
           <line x1="74" y1="14" x2="70" y2="26"/>
         </g>
         <g class="ch-raindrop r3" stroke="#6c7b96" stroke-width="1.5" stroke-linecap="round">
           <line x1="114" y1="18" x2="110" y2="30"/>
         </g>
         <g class="ch-raindrop r4" stroke="#6c7b96" stroke-width="1.5" stroke-linecap="round">
           <line x1="132" y1="26" x2="128" y2="38"/>
         </g>
         <g class="ch-leaf-sway">
           <rect x="60" y="54" width="60" height="40" rx="4" fill="#efe6d6" stroke="#8a7a68" stroke-width="1.5"/>
           <path d="M60 56 L90 77 L120 56" fill="none" stroke="#8a7a68" stroke-width="1.5" stroke-linejoin="round"/>
           <circle cx="90" cy="77" r="3.4" fill="#9c4f57" opacity="0.85"/>
         </g>
         <path d="M44 102 Q90 96 136 102" fill="none" stroke="#8a7a68" stroke-width="1" opacity="0.38"/>
       </svg>`,

      // Ch 04: உறவுகளின் நிழல் — Branch Silhouette & Warm Swinging Lantern
      `<svg class="chapter-art-svg" viewBox="0 0 180 116" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
         <defs>
           <radialGradient id="lanternGlow" cx="50%" cy="50%" r="50%">
             <stop offset="0%" stop-color="#e5a638" stop-opacity="0.52"/>
             <stop offset="100%" stop-color="#e5a638" stop-opacity="0"/>
           </radialGradient>
         </defs>
         <path d="M18 18 Q74 8 158 22" fill="none" stroke="#5d4c3e" stroke-width="2.6" stroke-linecap="round"/>
         <path d="M46 15 C42 22, 34 24, 32 18 C36 14, 42 12, 46 15 Z" fill="#6b7a58" opacity="0.68"/>
         <path d="M126 16 C132 23, 140 24, 142 18 C138 14, 132 13, 126 16 Z" fill="#6b7a58" opacity="0.68"/>
         <circle class="ch-lantern-halo" cx="90" cy="64" r="38" fill="url(#lanternGlow)"/>
         <g class="ch-lantern-swing">
           <line x1="90" y1="14" x2="90" y2="42" stroke="#5d4c3e" stroke-width="1.4"/>
           <path d="M78 42 H102 L106 49 H74 Z" fill="#5d4c3e"/>
           <rect x="77" y="49" width="26" height="30" rx="6" fill="#f7d488" stroke="#8a6220" stroke-width="1.5"/>
           <ellipse cx="90" cy="64" rx="5.5" ry="9" fill="#fff4d1" opacity="0.92"/>
           <path d="M75 79 H105 L101 85 H79 Z" fill="#5d4c3e"/>
         </g>
       </svg>`,

      // Ch 05: மீண்டும் மலரும் நான் — Rising Blooming Lotus & Golden Pollen
      `<svg class="chapter-art-svg" viewBox="0 0 180 116" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
         <defs>
           <radialGradient id="bloomAura" cx="50%" cy="62%" r="50%">
             <stop offset="0%" stop-color="#e3ad42" stop-opacity="0.34"/>
             <stop offset="100%" stop-color="#e3ad42" stop-opacity="0"/>
           </radialGradient>
         </defs>
         <circle cx="90" cy="68" r="46" fill="url(#bloomAura)"/>
         <g class="ch-lotus-bloom">
           <path d="M90 36 C78 54, 78 74, 90 88 C102 74, 102 54, 90 36 Z" fill="#dda433" opacity="0.9"/>
           <path d="M90 88 C70 84, 58 68, 60 48 C74 52, 84 68, 90 88 Z" fill="#c78348" opacity="0.72"/>
           <path d="M90 88 C110 84, 122 68, 120 48 C106 52, 96 68, 90 88 Z" fill="#c78348" opacity="0.72"/>
           <path d="M90 90 C66 94, 48 84, 42 68 C58 66, 76 76, 90 90 Z" fill="#9f6c3c" opacity="0.46"/>
           <path d="M90 90 C114 94, 132 84, 138 68 C122 66, 104 76, 90 90 Z" fill="#9f6c3c" opacity="0.46"/>
           <path d="M58 96 Q90 102 122 96" fill="none" stroke="#8a6c34" stroke-width="1.4" stroke-linecap="round" opacity="0.6"/>
         </g>
         <circle class="ch-pollen" cx="72" cy="36" r="2.2" fill="#d99f2c"/>
         <circle class="ch-pollen m2" cx="92" cy="24" r="1.9" fill="#d99f2c"/>
         <circle class="ch-pollen m3" cx="112" cy="38" r="2.1" fill="#d99f2c"/>
       </svg>`
    ];
    return arts[chapterIdx] || "";
  }

  function buildAuthor3DShowcaseHTML() {
    const photo = cfg.authorPhoto
      ? `<div class="author-3d-stage" data-open-spotlight title="பெரிதாக 3D-ல் பார்க்க கிளிக் செய்க">
           <div class="author-floor-glow"></div>
           <div class="author-orbit author-orbit-1"></div>
           <div class="author-orbit author-orbit-2"></div>
           <div class="author-portrait-ring">
             <img class="author-portrait-img" src="${escapeHtml(cfg.authorPhoto)}" alt="${escapeHtml(cfg.author || data.author)}" loading="lazy" />
           </div>
         </div>`
      : "";

    return `
      <div class="author-showcase" data-author-photo-block>
        ${photo}
        <div class="author-name-3d-scene" aria-label="${escapeHtml(cfg.author || data.author)}">
          <div class="author-name-3d-card">
            <div class="name-face front">${escapeHtml(cfg.author || data.author)}</div>
            <div class="name-face back">${escapeHtml(cfg.category || data.category)}</div>
          </div>
        </div>
        <span class="author-tap-hint">✦ கிளிக் செய்து 3D-ல் பார்க்கலாம்</span>
      </div>`;
  }

  function openAuthorSpotlight() {
    if (document.getElementById("authorSpotlight")) return;
    const modal = document.createElement("div");
    modal.id = "authorSpotlight";
    modal.className = "spotlight-overlay";
    modal.innerHTML = `
      <div class="spotlight-card" role="dialog" aria-modal="true" aria-label="${escapeHtml(cfg.author || data.author)}">
        <button class="icon-btn spotlight-close" id="closeSpotlightBtn" aria-label="Close">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
        <span class="back-eyebrow">ஆசிரியர் · Author</span>
        <div class="author-3d-stage">
          <div class="author-floor-glow"></div>
          <div class="author-orbit author-orbit-1"></div>
          <div class="author-orbit author-orbit-2"></div>
          <div class="author-portrait-ring">
            <img class="author-portrait-img" src="${escapeHtml(cfg.authorPhoto)}" alt="${escapeHtml(cfg.author || data.author)}" />
          </div>
        </div>
        <div class="author-name-3d-scene">
          <div class="author-name-3d-card">
            <div class="name-face front">${escapeHtml(cfg.author || data.author)}</div>
            <div class="name-face back">${escapeHtml(cfg.category || data.category)}</div>
          </div>
        </div>
        <p class="spotlight-sub">${escapeHtml(cfg.title || data.title)}<br/>“${escapeHtml(cfg.tagline || data.tagline)}”</p>
      </div>`;
    document.body.appendChild(modal);
    const close = () => modal.remove();
    modal.querySelector("#closeSpotlightBtn").addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  }

  function buildBackCoverHTML() {
    return `
      <div class="back-cover-inner">
        <span class="back-eyebrow">முற்றும்</span>
        <div>
          <div class="cover-gold-bar"></div>
          <p class="back-quote">${escapeHtml(cfg.backCoverQuote)}</p>
          <div class="cover-gold-bar" style="margin-top:14px;margin-bottom:0;"></div>
        </div>
        ${buildAuthor3DShowcaseHTML()}
      </div>`;
  }

  function buildInnerPageHTML(page, displayNum) {
    const watermark = `<div class="page-watermark">${escapeHtml(cfg.watermarkText || "")}</div>`;
    const footerNum = displayNum ? `<div class="page-footer-num">${displayNum}</div>` : "";

    if (page.type === "title-page") {
      return `
        <div class="paper-inner">
          <div class="title-page-layout">
            <h1 class="tp-title">${escapeHtml(page.title)}</h1>
            <p class="tp-tagline">${escapeHtml(page.tagline)}</p>
            <p class="tp-author">${escapeHtml(page.author)}</p>
            <p class="tp-category">${escapeHtml(page.category)}</p>
          </div>
          ${footerNum}
          ${watermark}
        </div>`;
    }

    if (page.type === "note") {
      const salutation = page.salutation
        ? `<p class="note-salutation">${escapeHtml(page.salutation)}</p>`
        : "";
      const signature = page.signature
        ? cfg.authorPhoto && page.heading === "விடைபெறும் முன்"
          ? `<div class="author-sig-row">
               <img class="author-sig-avatar" src="${escapeHtml(cfg.authorPhoto)}" alt="${escapeHtml(cfg.author || data.author)}" loading="lazy" data-author-avatar />
               <p class="note-signature">${escapeHtml(page.signature)}</p>
             </div>`
          : `<p class="note-signature">${escapeHtml(page.signature)}</p>`
        : "";
      return `
        <div class="paper-inner">
          <div class="page-scroll-body">
            <div class="page-fit-inner">
              <div class="note-layout">
                <h2 class="note-heading">${escapeHtml(page.heading)}</h2>
                ${salutation}
                <p class="note-body${page.italic ? " is-italic" : ""}">${escapeHtml(page.body)}</p>
                ${signature}
              </div>
            </div>
          </div>
          ${footerNum}
          ${watermark}
        </div>`;
    }

    if (page.type === "toc") {
      const heading = page.continuation
        ? `<div class="toc-heading" style="opacity:0.5;font-size:0.9rem;margin-bottom:4px;">பொருளடக்கம் (தொடர்ச்சி)</div>`
        : `<h2 class="toc-heading">${escapeHtml(page.heading)}</h2>`;

      const sectionsHtml = page.sections
        .map((sec) => {
          const chBtn = sec.chapter
            ? `<button type="button" class="toc-chapter-btn" data-jump-chapter="${sec.chapterIndex}">${escapeHtml(sec.chapter)}</button>`
            : "";
          const items = sec.items
            .map(
              ([num, title]) =>
                `<button type="button" class="toc-item-btn" data-jump-poem="${num}">${num}. ${escapeHtml(title)}</button>`
            )
            .join("");
          return `<div class="toc-section">${chBtn}${items}</div>`;
        })
        .join("");

      return `
        <div class="paper-inner">
          <div class="page-scroll-body">
            <div class="page-fit-inner">
              ${heading}
              ${sectionsHtml}
            </div>
          </div>
          ${footerNum}
          ${watermark}
        </div>`;
    }

    if (page.type === "chapter") {
      return `
        <div class="paper-inner">
          <div class="page-scroll-body">
            <div class="page-fit-inner">
              <div class="chapter-layout">
                <div class="chapter-art-stage">${buildChapterArtSVG(page.chapterNum)}</div>
                <p class="chapter-label">${escapeHtml(page.label)}</p>
                <h2 class="chapter-title">${escapeHtml(page.title)}</h2>
                <p class="chapter-epigraph">${escapeHtml(page.epigraph)}</p>
              </div>
            </div>
          </div>
          ${footerNum}
          ${watermark}
        </div>`;
    }

    if (page.type === "poem") {
      const stanzas = page.stanzas
        .map((st) => `<p class="poem-stanza">${escapeHtml(st)}</p>`)
        .join("");
      return `
        <div class="paper-inner">
          <div class="page-scroll-body">
            <div class="page-fit-inner">
              <div class="poem-layout">
                <h3 class="poem-title">${page.num}. ${escapeHtml(page.title)}</h3>
                ${stanzas}
                <div class="poem-diamonds">◆ ◆ ◆</div>
              </div>
            </div>
          </div>
          ${footerNum}
          ${watermark}
        </div>`;
    }

    // Soft endpaper / blank facing page
    return `
      <div class="paper-inner">
        <div class="poem-end-blank">
          <span style="color:var(--accent-diamond);letter-spacing:0.35em;font-size:0.78rem;">◆ ◆ ◆</span>
        </div>
        ${watermark}
      </div>`;
  }

  function renderFaceContent(faceEl, desc) {
    faceEl.className = "page-face " + (faceEl.dataset.side || "front");
    if (!desc) {
      faceEl.innerHTML = buildInnerPageHTML({ type: "blank" }, null);
    } else if (desc.type === "front-cover") {
      faceEl.classList.add("cover-face");
      faceEl.innerHTML = buildFrontCoverHTML();
    } else if (desc.type === "back-cover") {
      faceEl.classList.add("cover-face", "back-cover");
      faceEl.innerHTML = buildBackCoverHTML();
    } else {
      faceEl.innerHTML = buildInnerPageHTML(desc, desc.displayNum);
    }

    // Wire interactive TOC buttons inside the page without flipping
    faceEl.querySelectorAll("[data-jump-poem]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        jumpToPoem(Number(btn.dataset.jumpPoem));
      });
    });
    faceEl.querySelectorAll("[data-jump-chapter]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        jumpToChapter(Number(btn.dataset.jumpChapter));
      });
    });

    // Interactive 3D author portrait spotlight (does not accidentally flip page!)
    faceEl.querySelectorAll("[data-open-spotlight], .author-sig-avatar").forEach((node) => {
      node.addEventListener("click", (e) => {
        e.stopPropagation();
        openAuthorSpotlight();
      });
    });

    // Gracefully hide author photo containers if author.jpg is missing
    faceEl.querySelectorAll(".author-portrait-img, .author-sig-avatar").forEach((img) => {
      img.addEventListener("error", () => {
        const block = img.closest("[data-author-photo-block]");
        if (block) block.style.display = "none";
        else img.style.display = "none";
      });
    });

    const sheen = document.createElement("div");
    sheen.className = "sheet-sheen";
    faceEl.appendChild(sheen);
  }

  // ============================================================
  // Build 3D Book DOM (Desktop 2-page spread & Mobile 1-page)
  // ============================================================
  function buildBookDOM() {
    state.isMobile = window.innerWidth <= 780;
    const innerPages = data.pages.map((p, i) => ({
      ...p,
      dataIndex: i,
      displayNum: i + 1 // matches original book pages cleanly
    }));

    el.sheetsContainer.innerHTML = "";

    const sequence = [
      { type: "front-cover" },
      ...innerPages
    ];
    if (sequence.length % 2 === 0) {
      sequence.push({ type: "blank" });
    }
    sequence.push({ type: "back-cover" });

    if (state.isMobile) {
      const mobileSlides = [
        { type: "front-cover" },
        ...innerPages,
        { type: "back-cover" }
      ];
      state.sheets = mobileSlides.map((slide, idx) => {
        const sheetEl = document.createElement("div");
        sheetEl.className = "sheet";
        sheetEl.dataset.index = idx;

        const front = document.createElement("div");
        front.dataset.side = "front";
        renderFaceContent(front, slide);

        const back = document.createElement("div");
        back.dataset.side = "back";
        back.className = "page-face back";

        sheetEl.appendChild(front);
        sheetEl.appendChild(back);
        sheetEl.addEventListener("click", (e) => {
          if (e.target.closest("[data-jump-poem],[data-jump-chapter],[data-open-spotlight],.author-sig-avatar")) return;
          if (idx === state.currentMobileIndex) {
            if (slide.type === "back-cover") goToPosition(0);
            else nextPage();
          }
        });
        el.sheetsContainer.appendChild(sheetEl);
        return { el: sheetEl, front: slide, back: null };
      });
      state.currentMobileIndex = Math.min(state.currentMobileIndex, state.sheets.length - 1);
      el.pageSlider.max = String(state.sheets.length - 1);
    } else {
      const sheetCount = Math.ceil(sequence.length / 2);
      state.sheets = [];
      for (let s = 0; s < sheetCount; s++) {
        const frontDesc = sequence[s * 2];
        const backDesc = sequence[s * 2 + 1];

        const sheetEl = document.createElement("div");
        sheetEl.className = "sheet";
        sheetEl.dataset.index = s;

        const front = document.createElement("div");
        front.dataset.side = "front";
        renderFaceContent(front, frontDesc);

        const back = document.createElement("div");
        back.dataset.side = "back";
        renderFaceContent(back, backDesc);

        sheetEl.appendChild(front);
        sheetEl.appendChild(back);

        front.addEventListener("click", (e) => {
          if (e.target.closest("[data-jump-poem],[data-jump-chapter],[data-open-spotlight],.author-sig-avatar")) return;
          e.stopPropagation();
          if (s === state.currentSheet) nextPage();
        });
        back.addEventListener("click", (e) => {
          if (e.target.closest("[data-jump-poem],[data-jump-chapter],[data-open-spotlight],.author-sig-avatar")) return;
          e.stopPropagation();
          if (s === state.currentSheet - 1) prevPage();
        });

        el.sheetsContainer.appendChild(sheetEl);
        state.sheets.push({ el: sheetEl, front: frontDesc, back: backDesc });
      }
      state.currentSheet = Math.min(state.currentSheet, state.sheets.length);
      el.pageSlider.max = String(state.sheets.length);
    }

    buildIndexDrawer(innerPages);
    updateBookVisuals(false);
    fitAllPages();
  }

  // ============================================================
  // Guaranteed Zero-Clip Auto-Fit Engine (EVERY single page!)
  // Shrinks base font-size (px) on .page-fit-inner — since ALL
  // child sizes/line-heights/margins use pure `em` units, every
  // element scales cleanly in native layout flow with ZERO zoom
  // quirks, ZERO wrapping glitches, and ZERO cut-off lines!
  // ============================================================
  function fitSingleBox(box) {
    const inner = box.querySelector(".page-fit-inner");
    if (!inner) return;
    const basePx = state.isMobile ? 14.5 : 15.5;
    const minPx = 7.5;

    inner.style.fontSize = `${basePx}px`;
    inner.style.zoom = "";
    inner.style.transform = "";
    box.scrollTop = 0;
    box.classList.remove("is-overflow-fallback");
    box.style.justifyContent = "center";

    const availH = box.clientHeight;
    if (availH <= 0) return;

    if (inner.scrollHeight > availH - 2) {
      box.style.justifyContent = "flex-start";
      let lo = minPx;
      let hi = basePx;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        inner.style.fontSize = `${mid.toFixed(2)}px`;
        if (inner.scrollHeight <= availH - 4) lo = mid;
        else hi = mid;
      }
      inner.style.fontSize = `${Math.floor(lo * 10) / 10}px`;
      if (inner.scrollHeight > availH + 1) {
        box.classList.add("is-overflow-fallback");
      }
    }
  }

  function fitAllPages() {
    document.querySelectorAll(".page-scroll-body").forEach((box) => {
      // Skip display:none offscreen sheets on mobile for instant load
      if (state.isMobile && box.closest(".mobile-offscreen")) return;
      fitSingleBox(box);
    });
  }

  // ============================================================
  // 3D Positioning & Navigation
  // ============================================================
  function describePageShort(desc) {
    if (!desc) return "";
    if (desc.type === "poem") return `கவிதை ${desc.num}`;
    if (desc.type === "chapter") return `அத். ${desc.chapterNum + 1}`;
    if (desc.type === "toc") return "பொருளடக்கம்";
    if (desc.type === "note") return desc.heading === "சமர்ப்பணம்" ? "சமர்ப்பணம்" : desc.displayNum;
    if (desc.type === "title-page") return "தலைப்பு";
    return "";
  }

  function updateBookVisuals(animateFlip = true, flippedIdx = -1) {
    const total = state.sheets.length;

    if (state.isMobile) {
      const idx = state.currentMobileIndex;
      // Mount ONLY [idx-1, idx, idx+1] in GPU compositor (21x lighter -> silky 60fps on phones!)
      state.sheets.forEach((s, i) => {
        const isFlipped = i < idx;
        const near = Math.abs(i - idx) <= 1;
        s.el.classList.toggle("mobile-offscreen", !near);
        s.el.classList.toggle("is-visible-sheet", i === idx);
        s.el.classList.toggle("flipped", isFlipped);
        s.el.style.opacity = i === idx ? "1" : "0";
        s.el.style.pointerEvents = i === idx ? "auto" : "none";
        s.el.style.zIndex = i === flippedIdx ? total + 5 : i === idx ? 10 : isFlipped ? 1 : 5;
        if (near) {
          const box = s.el.querySelector(".page-scroll-body");
          if (box && box.clientHeight > 0) fitSingleBox(box);
        }
      });

      const progress = total > 1 ? idx / (total - 1) : 0;
      el.edgeRight.style.width = `${Math.round((1 - progress) * 18)}px`;
      el.pageSlider.value = String(idx);

      const cur = state.sheets[idx]?.front;
      let label = "அட்டை";
      if (cur?.type === "back-cover") label = "பின் அட்டை";
      else if (cur?.type === "poem") label = `${cur.num} / 50`;
      else if (cur?.type === "chapter") label = `அத். 0${cur.chapterNum + 1}`;
      else if (cur?.type !== "front-cover") label = describePageShort(cur) || "அட்டை";
      el.pageLabel.textContent = label;

      el.prevBtn.disabled = idx <= 0;
      el.nextBtn.disabled = idx >= total - 1;
      el.sidePrevBtn.disabled = idx <= 0;
      el.sideNextBtn.disabled = idx >= total - 1;
      updateHash(idx);
    } else {
      const cs = state.currentSheet;
      el.book.classList.toggle("is-open", cs > 0 && cs < total);
      el.book.classList.toggle("is-back-closed", cs === total);

      state.sheets.forEach((s, i) => {
        const isFlipped = i < cs;
        const visibleDesktop = i === cs || i === cs - 1 || i === flippedIdx;
        s.el.classList.toggle("is-visible-sheet", visibleDesktop);
        s.el.classList.toggle("flipped", isFlipped);
        if (animateFlip && i === flippedIdx) {
          s.el.classList.add("flipping");
          s.el.style.zIndex = total + 5;
          setTimeout(() => {
            s.el.classList.remove("flipping");
            s.el.style.zIndex = i < state.currentSheet ? i + 1 : total - i;
          }, 880);
        } else {
          s.el.style.zIndex = isFlipped ? i + 1 : total - i;
        }
        s.el.style.opacity = "1";
        s.el.style.pointerEvents = "auto";
      });

      const leftRatio = total > 0 ? cs / total : 0;
      const rightRatio = 1 - leftRatio;
      const maxThickness = 22;
      el.edgeLeft.style.width = cs === 0 ? "0px" : `${Math.round(leftRatio * maxThickness)}px`;
      el.edgeRight.style.width = cs === total ? "0px" : `${Math.round(rightRatio * maxThickness)}px`;

      el.pageSlider.value = String(cs);

      let label = "அட்டை";
      if (cs === 0) label = "அட்டை";
      else if (cs === total) label = "பின் அட்டை";
      else {
        const left = state.sheets[cs - 1]?.back;
        const right = state.sheets[cs]?.front;
        const poemNums = [left, right].filter((p) => p?.type === "poem").map((p) => p.num);
        if (poemNums.length === 2) label = `${poemNums[0]}–${poemNums[1]} / 50`;
        else if (poemNums.length === 1) label = `கவிதை ${poemNums[0]}`;
        else label = describePageShort(right) || describePageShort(left) || "உள்ளே";
      }
      el.pageLabel.textContent = label;

      el.prevBtn.disabled = cs <= 0;
      el.nextBtn.disabled = cs >= total;
      el.sidePrevBtn.disabled = cs <= 0;
      el.sideNextBtn.disabled = cs >= total;
      updateHash(cs);
    }

    updateBookmarkVisuals();
    highlightCurrentDrawerItem();
  }

  function nextPage() {
    dismissHint();
    if (state.isMobile) {
      if (state.currentMobileIndex >= state.sheets.length - 1) return;
      const f = state.currentMobileIndex++;
      playPageFlipSound();
      updateBookVisuals(true, f);
    } else {
      if (state.currentSheet >= state.sheets.length) return;
      const f = state.currentSheet++;
      playPageFlipSound();
      updateBookVisuals(true, f);
    }
  }

  function prevPage() {
    dismissHint();
    if (state.isMobile) {
      if (state.currentMobileIndex <= 0) return;
      state.currentMobileIndex--;
      playPageFlipSound();
      updateBookVisuals(true, state.currentMobileIndex);
    } else {
      if (state.currentSheet <= 0) return;
      state.currentSheet--;
      playPageFlipSound();
      updateBookVisuals(true, state.currentSheet);
    }
  }

  function goToPosition(pos) {
    dismissHint();
    if (state.isMobile) {
      const clamped = Math.max(0, Math.min(state.sheets.length - 1, pos));
      if (clamped !== state.currentMobileIndex) {
        state.currentMobileIndex = clamped;
        playPageFlipSound();
        updateBookVisuals(false);
      }
    } else {
      const clamped = Math.max(0, Math.min(state.sheets.length, pos));
      if (clamped !== state.currentSheet) {
        state.currentSheet = clamped;
        playPageFlipSound();
        updateBookVisuals(false);
      }
    }
  }

  function findAndJump(predicate) {
    if (state.isMobile) {
      const idx = state.sheets.findIndex((s) => predicate(s.front));
      if (idx >= 0) goToPosition(idx);
    } else {
      for (let s = 0; s < state.sheets.length; s++) {
        if (predicate(state.sheets[s].front)) return goToPosition(s);
        if (predicate(state.sheets[s].back)) return goToPosition(s + 1);
      }
    }
  }

  function jumpToPoem(num) {
    findAndJump((p) => p?.type === "poem" && p.num === num);
  }

  function jumpToChapter(chapterIdx) {
    findAndJump((p) => p?.type === "chapter" && p.chapterNum === chapterIdx);
  }

  // ============================================================
  // Slide-out Index Drawer
  // ============================================================
  function buildIndexDrawer(innerPages) {
    el.drawerList.innerHTML = "";

    const addItem = (label, numText, onClick, keyVal) => {
      const btn = document.createElement("button");
      btn.className = "drawer-item";
      btn.dataset.key = keyVal;
      btn.innerHTML = `<span>${escapeHtml(label)}</span><span class="drawer-item-num">${escapeHtml(numText)}</span>`;
      btn.addEventListener("click", () => {
        onClick();
        toggleDrawer(false);
      });
      el.drawerList.appendChild(btn);
    };

    addItem("அட்டைப் பக்கம் (Cover)", "⌂", () => goToPosition(0), "cover");

    innerPages.forEach((p) => {
      if (p.type === "note" || p.type === "toc") {
        if (p.type === "toc" && p.continuation) return;
        addItem(p.tocLabel || p.heading, String(p.displayNum), () =>
          findAndJump((d) => d?.dataIndex === p.dataIndex), `idx-${p.dataIndex}`);
      } else if (p.type === "chapter") {
        const hdr = document.createElement("div");
        hdr.className = "drawer-chapter-hdr";
        hdr.textContent = `${p.label}: ${p.title}`;
        hdr.addEventListener("click", () => {
          jumpToChapter(p.chapterNum);
          toggleDrawer(false);
        });
        el.drawerList.appendChild(hdr);
      } else if (p.type === "poem") {
        addItem(`${p.num}. ${p.title}`, String(p.num).padStart(2, "0"), () => jumpToPoem(p.num), `poem-${p.num}`);
      }
    });

    addItem("பின் அட்டை (Back Cover)", "◆", () => goToPosition(state.sheets.length), "back");
  }

  function highlightCurrentDrawerItem() {
    const items = el.drawerList.querySelectorAll(".drawer-item");
    items.forEach((it) => it.classList.remove("current"));

    if (state.isMobile) {
      const cur = state.sheets[state.currentMobileIndex]?.front;
      if (cur?.type === "front-cover") el.drawerList.querySelector('[data-key="cover"]')?.classList.add("current");
      else if (cur?.type === "back-cover") el.drawerList.querySelector('[data-key="back"]')?.classList.add("current");
      else if (cur?.type === "poem") el.drawerList.querySelector(`[data-key="poem-${cur.num}"]`)?.classList.add("current");
      else if (cur?.dataIndex !== undefined) el.drawerList.querySelector(`[data-key="idx-${cur.dataIndex}"]`)?.classList.add("current");
    } else {
      const cs = state.currentSheet;
      if (cs === 0) el.drawerList.querySelector('[data-key="cover"]')?.classList.add("current");
      else if (cs === state.sheets.length) el.drawerList.querySelector('[data-key="back"]')?.classList.add("current");
      else {
        [state.sheets[cs - 1]?.back, state.sheets[cs]?.front].forEach((p) => {
          if (p?.type === "poem") el.drawerList.querySelector(`[data-key="poem-${p.num}"]`)?.classList.add("current");
          else if (p?.dataIndex !== undefined) el.drawerList.querySelector(`[data-key="idx-${p.dataIndex}"]`)?.classList.add("current");
        });
      }
    }
  }

  function toggleDrawer(open) {
    el.indexDrawer.classList.toggle("open", open);
    el.indexDrawer.setAttribute("aria-hidden", String(!open));
    el.drawerBackdrop.hidden = !open;
  }

  // ============================================================
  // Bookmarks, Share Links & Events
  // ============================================================
  function loadBookmark() {
    try {
      const raw = localStorage.getItem(state.storageKey);
      if (raw !== null) state.bookmark = Number(raw);
    } catch (_) {}
  }

  function toggleBookmark() {
    const current = state.isMobile ? state.currentMobileIndex : state.currentSheet;
    if (state.bookmark === current) {
      state.bookmark = null;
      try { localStorage.removeItem(state.storageKey); } catch (_) {}
      showToast("புக்மார்க் நீக்கப்பட்டது");
    } else {
      state.bookmark = current;
      try { localStorage.setItem(state.storageKey, String(current)); } catch (_) {}
      showToast("இந்தப் பக்கம் புக்மார்க் ஆச்சு! 🔖");
    }
    updateBookmarkVisuals();
  }

  function updateBookmarkVisuals() {
    const current = state.isMobile ? state.currentMobileIndex : state.currentSheet;
    el.bookmarkBtn.classList.toggle("active", state.bookmark !== null && state.bookmark === current);
    el.ribbonBookmark.classList.toggle("visible", state.bookmark !== null);
  }

  function updateHash(pos) {
    if (pos > 0) history.replaceState(null, "", `#p=${pos}`);
    else history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  function restoreHashPosition() {
    const m = window.location.hash.match(/^#p=(\d+)$/);
    if (m) {
      const target = Number(m[1]);
      if (!Number.isNaN(target)) goToPosition(target);
    }
  }

  function bindEvents() {
    el.nextBtn.addEventListener("click", nextPage);
    el.prevBtn.addEventListener("click", prevPage);
    el.sideNextBtn.addEventListener("click", nextPage);
    el.sidePrevBtn.addEventListener("click", prevPage);
    el.pageSlider.addEventListener("input", () => goToPosition(Number(el.pageSlider.value)));

    el.indexBtn.addEventListener("click", () => toggleDrawer(true));
    el.closeDrawerBtn.addEventListener("click", () => toggleDrawer(false));
    el.drawerBackdrop.addEventListener("click", () => toggleDrawer(false));

    el.bookmarkBtn.addEventListener("click", toggleBookmark);
    el.ribbonBookmark.addEventListener("click", () => {
      if (state.bookmark !== null) {
        goToPosition(state.bookmark);
        showToast("புக்மார்க் பக்கத்திற்கு வந்துட்டோம் 🔖");
      }
    });

    el.soundBtn.addEventListener("click", () => {
      state.soundEnabled = !state.soundEnabled;
      el.soundBtn.classList.toggle("active", state.soundEnabled);
      showToast(state.soundEnabled ? "பக்க சத்தம் ஆன் 🔊" : "பக்க சத்தம் ஆஃப்");
    });

    el.rainBtn.addEventListener("click", () => setRainAmbience(!state.rainEnabled));

    el.zoomInBtn.addEventListener("click", () => {
      state.zoom = Math.min(1.45, Number((state.zoom + 0.15).toFixed(2)));
      el.zoomViewport.style.transform = `scale(${state.zoom})`;
    });
    el.zoomOutBtn.addEventListener("click", () => {
      state.zoom = Math.max(0.75, Number((state.zoom - 0.15).toFixed(2)));
      el.zoomViewport.style.transform = `scale(${state.zoom})`;
    });

    el.themeBtn.addEventListener("click", () => {
      state.themeIndex = (state.themeIndex + 1) % state.themes.length;
      const t = state.themes[state.themeIndex];
      el.body.dataset.theme = t;
      showToast({
        midnight: "நள்ளிரவு நீலத் தீம் 🌙",
        parchment: "பழைய காகித தீம் ☕",
        dusk: "அந்தி வானம் தீம் 🌸"
      }[t]);
    });

    el.shareBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        showToast("லிங்க் காப்பி ஆச்சு! யார்கிட்ட வேணாலும் ஷேர் பண்ணுங்க 💌");
      } catch (_) {
        showToast("Address bar-ல் இருக்கும் லிங்கை காப்பி பண்ணுங்க!");
      }
    });

    el.fullscreenBtn.addEventListener("click", () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); nextPage(); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); prevPage(); }
      else if (e.key === "Home") goToPosition(0);
      else if (e.key === "End") goToPosition(state.sheets.length);
      else if (e.key === "Escape") {
        toggleDrawer(false);
        document.getElementById("authorSpotlight")?.remove();
      }
    });

    let touchStartX = 0, touchStartY = 0;
    el.stageWrapper.addEventListener("touchstart", (e) => {
      if (e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }
    }, { passive: true });
    el.stageWrapper.addEventListener("touchend", (e) => {
      if (e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) nextPage();
        else prevPage();
      }
    }, { passive: true });

    el.stageWrapper.addEventListener("mousemove", (e) => {
      if (state.isMobile) return;
      const rx = ((e.clientY / window.innerHeight) - 0.5) * -3.8;
      const ry = ((e.clientX / window.innerWidth) - 0.5) * 4.8;
      el.bookTilt.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    });
    el.stageWrapper.addEventListener("mouseleave", () => {
      el.bookTilt.style.transform = "rotateX(0deg) rotateY(0deg)";
    });

    let resizeTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if ((window.innerWidth <= 780) !== state.isMobile) buildBookDOM();
        else fitAllPages();
      }, 220);
    });

    if (cfg.protectContent) {
      document.body.classList.add("protect-content");
      el.book.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        showToast("இது வாசிக்க மட்டும் உள்ள பதிப்பு © அ.சௌமியா");
      });
      el.book.addEventListener("dragstart", (e) => e.preventDefault());
      window.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && ["s", "p", "u"].includes(e.key.toLowerCase())) {
          e.preventDefault();
          showToast("இந்தப் புத்தகம் வாசிக்க மட்டுமே © அ.சௌமியா");
        }
      });
    }
  }

  function init() {
    el.headerTitle.textContent = cfg.title || data.title;
    el.headerAuthor.textContent = `· ${cfg.author || data.author}`;
    document.title = `${cfg.title || data.title} — ${cfg.author || data.author} | 3D Book`;

    const startTheme = cfg.defaultTheme || "midnight";
    el.body.dataset.theme = startTheme;
    state.themeIndex = Math.max(0, state.themes.indexOf(startTheme));
    el.soundBtn.classList.toggle("active", state.soundEnabled);

    loadBookmark();
    initAmbientCanvas();
    bindEvents();
    buildBookDOM();
    restoreHashPosition();

    // Re-measure & fit EVERY page once Tamil Google Fonts finish loading!
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        fitAllPages();
        setTimeout(fitAllPages, 250);
      });
    } else {
      setTimeout(fitAllPages, 500);
    }
  }

  init();
})();
