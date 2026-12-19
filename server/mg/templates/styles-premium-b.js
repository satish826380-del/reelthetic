/*
  Premium style packs B (load after templates.js):
  editorial_serif, cinematic_doc, retro_vhs, luxury_dark, realtor_hud
*/
(function () {
  "use strict";
  const U = MG.util, { el, esc, icon, fx, spans, words, chars, center, outlineRect, rand, HI } = U;
  const { ease, seg, clamp, lerp } = MG;
  const out = (t, dur, b = 0.25) => ease.inCubic(seg(t, dur - b, dur));
  const key = w => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

  /* =================================================================
     EDITORIAL SERIF: calm premium, italic serif accents, gold, glass
     ================================================================= */
  const SERIF = "'Instrument Serif','Playfair Display',serif" + HI, SANS = "'Inter'" + HI, GOLD = "#e2bd76";

  const ed_caption = {
    label: "Serif accent caption",
    caption: true,
    defaults: { text: "the secret is consistency", accent: "consistency", y: 0.76 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "width:960px;text-align:center;text-shadow:0 2px 20px rgba(0,0,0,.5);");
      const acc = new Set(words(p.accent).map(key));
      const ws = words(p.text).map(w => acc.has(key(w))
        ? el("span", `display:inline-block;margin:0 .16em;font:italic 400 104px/1 ${SERIF};color:${GOLD};`, box, esc(w))
        : el("span", `display:inline-block;margin:0 .14em;font:500 54px/1.3 ${SANS};color:#fff;text-transform:lowercase;`, box, esc(w)));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3), step = Math.min(0.1, dur * 0.5 / Math.max(ws.length, 1));
          ws.forEach((n, i) => { const q = ease.outCubic(seg(t, i * step, i * step + 0.45)); fx(n, { op: q * (1 - o), y: lerp(22, 0, q), blur: (1 - q) * 10 + o * 8 }); });
        },
      };
    },
  };

  const ed_keyword_stack = {
    label: "Serif keyword stack",
    defaults: { lines: ["the", "quiet", "advantage"], accent: 1, y: 0.40 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "width:1000px;text-align:center;text-shadow:0 4px 30px rgba(0,0,0,.45);");
      const ls = (p.lines || []).slice(0, 4).map((l, i) => i === p.accent
        ? el("div", `font:italic 400 200px/0.95 ${SERIF};color:${GOLD};`, box, esc(l))
        : el("div", `font:600 58px/1.3 ${SANS};color:#fff;letter-spacing:8px;text-transform:uppercase;`, box, esc(l)));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.35);
          ls.forEach((n, i) => { const q = ease.outCubic(seg(t, i * 0.14, i * 0.14 + 0.55)); fx(n, { op: q * (1 - o), y: lerp(40, 0, q), blur: (1 - q) * 12 }); });
        },
      };
    },
  };

  const ed_glass_pill = {
    label: "Glass title pill",
    defaults: { text: "Chapter 2 · Pricing", y: 0.10 },
    mount(root, p) {
      const pill = center(root, 540, 1920 * p.y, `padding:22px 48px;border-radius:999px;background:rgba(255,255,255,.16);border:1.5px solid rgba(255,255,255,.45);backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);font:500 44px ${SANS};color:#fff;white-space:nowrap;box-shadow:0 12px 40px rgba(0,0,0,.25);`);
      pill.innerHTML = `<span style="font:italic 400 52px ${SERIF};color:${GOLD};margin-right:6px">✦</span>${esc(p.text)}`;
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3), q = ease.outExpo(seg(t, 0, 0.6));
          pill.style.opacity = seg(t, 0, 0.15) * (1 - o);
          pill.style.clipPath = `inset(0 ${(1 - q) * 50}% 0 ${(1 - q) * 50}% round 999px)`;
          pill.style.transform = `translate(-50%,-50%) translateY(${-o * 30}px)`;
        },
      };
    },
  };

  const ed_quote = {
    label: "Serif quote",
    defaults: { quote: "Taste is the only real moat.", author: "on building brands", dim: true },
    mount(root, p) {
      const shade = el("div", "position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.15),rgba(0,0,0,.7));", root);
      const box = center(root, 540, 960, "width:900px;text-align:center;color:#fff;");
      const mark = el("div", `font:italic 400 260px/0.6 ${SERIF};color:${GOLD};height:120px;`, box, "“");
      const q = el("div", `font:italic 400 108px/1.05 ${SERIF};text-wrap:balance;`, box, esc(p.quote));
      const line = el("div", `width:120px;height:2px;background:${GOLD};margin:44px auto 22px;transform-origin:center;`, box);
      const a = el("div", `font:500 36px ${SANS};letter-spacing:6px;text-transform:uppercase;color:rgba(255,255,255,.8);`, box, esc(p.author));
      if (!p.dim) shade.style.display = "none";
      return {
        update(t, dur) {
          const o = out(t, dur, 0.4);
          shade.style.opacity = ease.outCubic(seg(t, 0, 0.5)) * (1 - o);
          const qm = ease.outBack(seg(t, 0, 0.4)); fx(mark, { op: clamp(qm) * (1 - o), s: Math.max(0, qm) });
          const qq = ease.outCubic(seg(t, 0.2, 0.9)); fx(q, { op: qq * (1 - o), y: lerp(30, 0, qq), blur: (1 - qq) * 12 });
          line.style.transform = `scaleX(${ease.inOutCubic(seg(t, 0.7, 1.1)) * (1 - o)})`;
          fx(a, { op: ease.outCubic(seg(t, 0.9, 1.3)) * (1 - o) });
        },
      };
    },
  };

  const ed_name = {
    label: "Editorial name",
    defaults: { name: "Aman Verma", role: "Founder, Studio Nine", y: 0.80 },
    mount(root, p) {
      const box = el("div", `position:absolute;left:80px;top:${1920 * p.y}px;color:#fff;text-shadow:0 2px 18px rgba(0,0,0,.5);`, root);
      const n = el("div", `font:italic 400 96px/1 ${SERIF};`, box, esc(p.name));
      const line = el("div", `width:420px;height:2px;background:${GOLD};margin:18px 0 14px;transform-origin:left;`, box);
      const r = el("div", `font:500 34px ${SANS};letter-spacing:6px;text-transform:uppercase;color:rgba(255,255,255,.85);`, box, esc(p.role));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.35);
          const qn = ease.outCubic(seg(t, 0, 0.5)); fx(n, { op: qn * (1 - o), x: lerp(-30, 0, qn), blur: (1 - qn) * 8 });
          line.style.transform = `scaleX(${ease.inOutCubic(seg(t, 0.25, 0.7)) * (1 - o)})`;
          fx(r, { op: ease.outCubic(seg(t, 0.5, 0.9)) * (1 - o) });
        },
      };
    },
  };

  MG.register("editorial_serif", "Editorial serif", { ed_caption, ed_keyword_stack, ed_glass_pill, ed_quote, ed_name });

  /* =================================================================
     CINEMATIC DOC: letterbox, grain, wide-tracked serif titles
     ================================================================= */
  const CIN = "'Cinzel','Cormorant Garamond',serif" + HI, COR = "'Cormorant Garamond',serif" + HI, TYPE = "'Special Elite','Courier New',monospace" + HI;
  const NS = "http://www.w3.org/2000/svg";
  let grainId = 0;

  const cd_letterbox = {
    label: "Letterbox + grain",
    free: true,
    defaults: { bar: 300, grain: 0.18, warm: true },
    mount(root, p) {
      const id = "mg-grain-" + (++grainId);
      const top = el("div", `position:absolute;left:0;right:0;top:0;height:${p.bar}px;background:#000;`, root);
      const bot = el("div", `position:absolute;left:0;right:0;bottom:0;height:${p.bar}px;background:#000;`, root);
      const tint = el("div", `position:absolute;inset:0;background:${p.warm ? "rgba(255,170,90,.12)" : "rgba(80,120,160,.12)"};mix-blend-mode:soft-light;`, root);
      const vig = el("div", "position:absolute;inset:0;background:radial-gradient(85% 70% at 50% 50%,transparent 55%,rgba(0,0,0,.55));", root);
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("width", "1080"); svg.setAttribute("height", "1920");
      svg.style.cssText = `position:absolute;inset:0;mix-blend-mode:overlay;opacity:${p.grain};`;
      svg.innerHTML = `<filter id="${id}"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="1"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#${id})"/>`;
      root.appendChild(svg);
      const turb = svg.querySelector("feTurbulence");
      return {
        update(t, dur) {
          const q = ease.outCubic(seg(t, 0, 0.6)), o = ease.inCubic(seg(t, dur - 0.6, dur));
          top.style.transform = `translateY(${-(1 - q + o) * 100}%)`; bot.style.transform = `translateY(${(1 - q + o) * 100}%)`;
          tint.style.opacity = vig.style.opacity = q * (1 - o);
          turb.setAttribute("seed", Math.floor(t * 24) % 97);
          svg.style.opacity = p.grain * q * (1 - o);
        },
      };
    },
  };

  const cd_title = {
    label: "Cinematic title",
    defaults: { title: "THE LAST EMPIRE", sub: "a story of power", y: 0.50 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "width:1040px;text-align:center;color:#f3e7cf;text-shadow:0 0 40px rgba(0,0,0,.7);");
      const ti = el("div", `font:600 ${Math.min(96, Math.floor(1500 / Math.max(chars(p.title).length, 1)))}px/1.1 ${CIN};text-transform:uppercase;white-space:nowrap;`, box, esc(p.title));
      const sub = el("div", `font:italic 400 52px ${COR};margin-top:18px;color:rgba(243,231,207,.85);`, box, esc(p.sub));
      const leak = el("div", "position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,150,60,.45) 45%,rgba(255,220,150,.5) 50%,transparent 65%);mix-blend-mode:screen;", root);
      return {
        update(t, dur) {
          const o = out(t, dur, 0.6), q = ease.outCubic(seg(t, 0, 1.2));
          fx(ti, { op: q * (1 - o), blur: (1 - q) * 6 });
          ti.style.letterSpacing = `${lerp(30, 10, ease.outCubic(seg(t, 0, dur)))}px`;
          fx(sub, { op: ease.outCubic(seg(t, 0.7, 1.4)) * (1 - o) });
          const ql = seg(t, 0.2, 1.4); leak.style.opacity = Math.sin(Math.PI * ql) * 0.9; leak.style.transform = `translateX(${lerp(-60, 60, ql)}%)`;
        },
      };
    },
  };

  const cd_stamp = {
    label: "Typewriter stamp",
    defaults: { place: "BOMBAY, INDIA", date: "AUGUST 1993", y: 0.80 },
    mount(root, p) {
      const box = el("div", `position:absolute;left:80px;top:${1920 * p.y}px;font:400 50px/1.35 ${TYPE};color:#f3e7cf;text-shadow:0 2px 12px rgba(0,0,0,.7);`, root);
      const a = el("div", "", box), b = el("div", "", box);
      const cur = el("span", "display:inline-block;width:26px;height:44px;background:#f3e7cf;vertical-align:-6px;margin-left:4px;", null);
      const full = [String(p.place), String(p.date)];
      return {
        update(t, dur) {
          const o = out(t, dur, 0.4), cps = 18, n = Math.floor(t * cps);
          a.textContent = full[0].slice(0, n); b.textContent = n > full[0].length + 4 ? full[1].slice(0, n - full[0].length - 4) : "";
          (b.textContent ? b : a).appendChild(cur);
          cur.style.opacity = Math.floor(t * 2.5) % 2 ? 0 : 1;
          box.style.opacity = 1 - o;
        },
      };
    },
  };

  const cd_chapter = {
    label: "Chapter card",
    defaults: { num: "I", title: "The Beginning", dim: true },
    mount(root, p) {
      const shade = el("div", "position:absolute;inset:0;background:rgba(8,6,4,.72);", root);
      const box = center(root, 540, 960, "width:1000px;text-align:center;color:#f3e7cf;");
      const row = el("div", "display:flex;align-items:center;justify-content:center;gap:30px;", box);
      const l1 = el("div", "height:2px;width:200px;background:#c9a86a;transform-origin:right;", row);
      const ch = el("div", `font:600 42px ${CIN};letter-spacing:14px;color:#c9a86a;white-space:nowrap;`, row, "CHAPTER " + esc(p.num));
      const l2 = el("div", "height:2px;width:200px;background:#c9a86a;transform-origin:left;", row);
      const ti = el("div", `font:italic 500 130px/1.05 ${COR};margin-top:30px;text-wrap:balance;`, box, esc(p.title));
      if (!p.dim) shade.style.display = "none";
      return {
        update(t, dur) {
          const o = out(t, dur, 0.5);
          shade.style.opacity = ease.outCubic(seg(t, 0, 0.4)) * (1 - o);
          const ql = ease.inOutCubic(seg(t, 0.2, 0.8)); l1.style.transform = l2.style.transform = `scaleX(${ql * (1 - o)})`;
          fx(ch, { op: ease.outCubic(seg(t, 0.1, 0.5)) * (1 - o) });
          const qt = ease.outCubic(seg(t, 0.5, 1.3)); fx(ti, { op: qt * (1 - o), y: lerp(20, 0, qt), blur: (1 - qt) * 10 });
        },
      };
    },
  };

  const cd_quote_card = {
    label: "Old paper card",
    defaults: { quote: "It wasn't gold. It wasn't land. It was a flower.", author: "Amsterdam, 1637", y: 0.62 },
    mount(root, p) {
      const c = center(root, 540, 1920 * p.y, `width:820px;padding:70px 66px;background:radial-gradient(120% 100% at 30% 20%,#f4e6c4,#dcc394 70%,#c7a874);color:#3b2a14;box-shadow:0 30px 60px rgba(0,0,0,.5),inset 0 0 60px rgba(120,80,30,.35);text-align:center;`);
      el("div", `font:italic 500 68px/1.15 ${COR};text-wrap:balance;`, c, esc(p.quote));
      el("div", `font:400 34px ${TYPE};margin-top:36px;letter-spacing:3px;`, c, "— " + esc(p.author));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.35), q = ease.outBack(seg(t, 0, 0.55));
          c.style.opacity = seg(t, 0, 0.1) * (1 - o);
          c.style.transform = `translate(-50%,-50%) translateY(${lerp(500, 0, clamp(q)) + o * 200}px) rotate(${lerp(10, -2, clamp(q))}deg)`;
        },
      };
    },
  };

  MG.register("cinematic_doc", "Cinematic doc", { cd_letterbox, cd_title, cd_stamp, cd_chapter, cd_quote_card });

  /* =================================================================
     RETRO VHS: scanlines, RGB split, REC, timecode, glitch strips
     ================================================================= */
  const PIX = "'VT323',monospace" + HI, CHUNK = "'Archivo Black','Anton'" + HI;
  const rgbV = (j = 6) => `${-j}px 0 rgba(255,0,80,.85),${j}px 0 rgba(0,220,255,.85),0 0 24px rgba(255,255,255,.35)`;
  const rgb = (j = 6) => `text-shadow:${rgbV(j)};`;

  const vhs_overlay = {
    label: "VHS overlay",
    free: true,
    defaults: { label: "PLAY", start: 0 },
    mount(root, p) {
      const lines = el("div", "position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 3px,transparent 3px 7px);", root);
      const band = el("div", "position:absolute;left:0;right:0;height:120px;background:linear-gradient(180deg,transparent,rgba(255,255,255,.16),transparent);filter:blur(2px);", root);
      const tint = el("div", "position:absolute;inset:0;box-shadow:inset 0 0 160px rgba(0,0,0,.6);background:linear-gradient(90deg,rgba(255,0,90,.06),transparent 20%,transparent 80%,rgba(0,200,255,.06));", root);
      const play = el("div", `position:absolute;left:70px;top:90px;font:400 80px ${PIX};color:#fff;${rgb(3)}`, root, esc(p.label) + " ▶");
      const tc = el("div", `position:absolute;right:70px;top:90px;font:400 80px ${PIX};color:#fff;${rgb(3)}`, root);
      return {
        update(t, dur) {
          const o = out(t, dur, 0.2), s = Math.floor(Number(p.start) + t);
          [lines, band, tint, play, tc].forEach(n => (n.style.opacity = (1 - o)));
          band.style.top = `${((t * 0.35) % 1) * 2100 - 150}px`;
          tc.textContent = `SP 0${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
          play.style.transform = `translateX(${(rand(Math.floor(t * 12)) - 0.5) * 4}px)`;
        },
      };
    },
  };

  const vhs_title = {
    label: "RGB split title",
    defaults: { text: "TULIP MANIA", sub: "1637", y: 0.42 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "width:1040px;text-align:center;");
      const ti = el("div", `font:400 ${Math.min(170, Math.floor(1000 / (chars(p.text).length * 0.66)))}px/1 ${CHUNK};color:#fff7e0;text-transform:uppercase;white-space:nowrap;`, box, esc(p.text));
      const sub = el("div", `display:${p.sub ? "inline-block" : "none"};margin-top:20px;padding:6px 28px;background:#ff2d75;font:400 76px/1 ${PIX};color:#fff;`, box, esc(p.sub));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.2), g = rand(Math.floor(t * 15)), glitch = g > 0.82;
          const q = ease.outBack(seg(t, 0, 0.35));
          ti.style.textShadow = rgbV(glitch ? 16 : 6);
          fx(ti, { op: seg(t, 0, 0.05) * (1 - o), s: Math.max(0, lerp(1.4, 1, clamp(q))), x: glitch ? (g - 0.9) * 120 : 0 });
          fx(sub, { op: seg(t, 0.35, 0.4) * (1 - o), x: glitch ? -(g - 0.9) * 80 : 0 });
        },
      };
    },
  };

  const vhs_rec = {
    label: "REC + date",
    free: true,
    defaults: { date: "JAN 01 1999", y: 0.88 },
    mount(root, p) {
      const rec = el("div", `position:absolute;left:70px;top:${1920 * p.y}px;display:flex;align-items:center;gap:18px;font:400 80px ${PIX};color:#fff;${rgb(3)}`, root, `<span style="width:40px;height:40px;border-radius:50%;background:#ff2020;box-shadow:0 0 20px #ff2020"></span>REC`);
      const dot = rec.firstChild;
      const date = el("div", `position:absolute;right:70px;top:${1920 * p.y}px;font:400 80px ${PIX};color:#fff;${rgb(3)}`, root, esc(p.date));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.15);
          rec.style.opacity = date.style.opacity = 1 - o;
          dot.style.opacity = Math.floor(t * 2) % 2 ? 0.15 : 1;
        },
      };
    },
  };

  const vhs_glitch_word = {
    label: "Glitch strips",
    defaults: { word: "ERROR", color: "#ffffff", y: 0.56 },
    mount(root, p) {
      const Y = 1920 * p.y, fs = Math.min(240, Math.floor(1000 / (chars(p.word).length * 0.7))), N = 6;
      const strips = Array.from({ length: N }, (_, i) => el("div", `position:absolute;left:0;right:0;top:${Y - fs / 2}px;text-align:center;font:400 ${fs}px/1 ${CHUNK};color:${p.color};text-transform:uppercase;white-space:nowrap;clip-path:inset(${(i / N) * 100}% 0 ${100 - ((i + 1) / N) * 100}% 0);${rgb(5)}`, root, esc(p.word)));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.2), f = Math.floor(t * 18), settle = 1 - ease.outCubic(seg(t, 0, 0.6)), burst = rand(f * 7) > 0.85 ? 1 : 0;
          strips.forEach((s, i) => { const off = (rand(f * 13 + i) - 0.5) * (settle * 600 + burst * 140); fx(s, { op: seg(t, 0, 0.05) * (1 - o), x: off }); });
        },
      };
    },
  };

  const vhs_tv_bars = {
    label: "TV colour bars",
    defaults: { text: "PLEASE STAND BY" },
    mount(root, p) {
      const cols = ["#c0c0c0", "#c0c000", "#00c0c0", "#00c000", "#c000c0", "#c00000", "#0000c0"];
      const bg = el("div", "position:absolute;inset:0;display:flex;", root, cols.map(c => `<div style="flex:1;background:${c}"></div>`).join(""));
      const box = center(root, 540, 960, `padding:30px 50px;background:#111;border:6px solid #fff;font:400 92px/1 ${PIX};color:#fff;white-space:nowrap;`);
      box.textContent = p.text;
      const lines = el("div", "position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.25) 0 3px,transparent 3px 7px);", root);
      return {
        update(t, dur) {
          const o = out(t, dur, 0.15), fl = 0.85 + rand(Math.floor(t * 20)) * 0.15;
          bg.style.opacity = fl * ease.outCubic(seg(t, 0, 0.1)) * (1 - o);
          box.style.opacity = lines.style.opacity = (1 - o);
          bg.style.transform = `scaleY(${lerp(0.02, 1, ease.outExpo(seg(t, 0, 0.25)))})`;
        },
      };
    },
  };

  MG.register("retro_vhs", "Retro VHS", { vhs_overlay, vhs_title, vhs_rec, vhs_glitch_word, vhs_tv_bars });

  /* =================================================================
     LUXURY DARK: black cards, gold metallic serif, slow reveals
     ================================================================= */
  const PF = "'Playfair Display','Cormorant Garamond',serif" + HI;
  const GOLDG = "linear-gradient(180deg,#fff3c9 0%,#e8c46e 35%,#a8792b 60%,#f6dc8c 100%)";
  const goldText = `background:${GOLDG};-webkit-background-clip:text;background-clip:text;color:transparent;`;

  const lx_card_stack = {
    label: "Gold card fan",
    defaults: { words: ["voice", "currency", "empire"], y: 0.40 },
    mount(root, p) {
      const ws = (p.words || []).slice(0, 4), n = ws.length, Y = 1920 * p.y;
      const cards = ws.map((w, i) => {
        const c = el("div", `position:absolute;left:${540 - 165}px;top:${Y - 230}px;width:330px;height:460px;border-radius:28px;background:linear-gradient(160deg,#1a1a1a,#050505);border:3px solid #c9a24f;box-shadow:0 30px 60px rgba(0,0,0,.6);display:grid;place-items:center;transform-origin:50% 120%;`, root);
        el("div", `font:italic 600 ${Math.min(76, Math.floor(290 / (w.length * 0.5)))}px ${PF};${goldText}`, c, esc(w));
        return c;
      });
      return {
        update(t, dur) {
          const o = out(t, dur, 0.4);
          cards.forEach((c, i) => {
            const q = ease.outBack(seg(t, i * 0.15, i * 0.15 + 0.5)), k = n > 1 ? i / (n - 1) - 0.5 : 0, ang = k * 24, dx = k * 2 * Math.min(280, 820 / n);
            c.style.opacity = seg(t, i * 0.15, i * 0.15 + 0.1) * (1 - o);
            c.style.transform = `translate(${dx * clamp(q)}px,${lerp(500, 0, clamp(q)) + Math.abs(k) * 40 * clamp(q)}px) rotate(${ang * clamp(q)}deg) scale(${1 - o * 0.1})`;
          });
        },
      };
    },
  };

  const lx_gold_word = {
    label: "Gold metallic word",
    defaults: { lead: "he never asked for", word: "Respect", y: 0.70 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "width:1000px;text-align:center;");
      const lead = el("div", `font:italic 400 52px ${PF};color:rgba(255,255,255,.85);text-shadow:0 2px 16px rgba(0,0,0,.6);`, box, esc(p.lead));
      const wrap = el("div", "position:relative;display:inline-block;", box);
      const w = el("div", `font:700 170px/1.05 ${PF};${goldText}filter:drop-shadow(0 6px 18px rgba(0,0,0,.6));`, wrap, esc(p.word));
      const shine = el("div", `position:absolute;inset:0;font:700 170px/1.05 ${PF};background:linear-gradient(100deg,transparent 40%,rgba(255,255,255,.95) 50%,transparent 60%);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;`, wrap, esc(p.word));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.4);
          fx(lead, { op: ease.outCubic(seg(t, 0, 0.5)) * (1 - o) });
          const q = ease.outCubic(seg(t, 0.3, 1.0)); fx(wrap, { op: q * (1 - o), s: lerp(1.15, 1, q), blur: (1 - q) * 14 });
          shine.style.backgroundPosition = `${lerp(150, -50, seg(t, 0.8, 1.8))}% 0`;
        },
      };
    },
  };

  const lx_statement = {
    label: "Luxury statement",
    defaults: { lines: ["Loyalty was his only currency.", "Family was his strength."], y: 0.72 },
    mount(root, p) {
      const shade = el("div", "position:absolute;left:0;right:0;bottom:0;height:60%;background:linear-gradient(180deg,transparent,rgba(0,0,0,.85));", root);
      const box = center(root, 540, 1920 * p.y, "width:960px;text-align:center;");
      const ls = (p.lines || []).slice(0, 4).map(l => el("div", `font:400 60px/1.35 ${PF};color:#f5ecd9;letter-spacing:1px;`, box, esc(l)));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.5);
          shade.style.opacity = ease.outCubic(seg(t, 0, 0.5)) * (1 - o);
          const span = Math.max(0.5, (dur - 1) / Math.max(ls.length, 1));
          ls.forEach((n, i) => { const q = ease.outCubic(seg(t, 0.2 + i * span, 0.9 + i * span)); fx(n, { op: q * (1 - o), y: lerp(20, 0, q), blur: (1 - q) * 8 }); });
        },
      };
    },
  };

  const lx_divider_title = {
    label: "Ornament title",
    defaults: { title: "THE GODFATHER RULES", sub: "three lessons on power", y: 0.20 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "width:1000px;text-align:center;");
      const row = el("div", "display:flex;align-items:center;justify-content:center;gap:22px;margin-bottom:22px;", box);
      const l1 = el("div", "height:2px;width:240px;background:linear-gradient(90deg,transparent,#d8b260);transform-origin:right;", row);
      const dia = el("div", "width:22px;height:22px;background:#d8b260;transform:rotate(45deg);", row);
      const l2 = el("div", "height:2px;width:240px;background:linear-gradient(90deg,#d8b260,transparent);transform-origin:left;", row);
      const ti = el("div", `font:600 74px/1.1 ${PF};letter-spacing:8px;${goldText}text-wrap:balance;`, box, esc(p.title));
      const sub = el("div", `font:italic 400 46px ${PF};color:rgba(245,236,217,.85);margin-top:14px;`, box, esc(p.sub));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.4), ql = ease.inOutCubic(seg(t, 0, 0.7));
          l1.style.transform = l2.style.transform = `scaleX(${ql * (1 - o)})`;
          dia.style.transform = `rotate(${45 + (1 - ql) * 180}deg) scale(${ql * (1 - o)})`;
          const q = ease.outCubic(seg(t, 0.3, 1.0)); fx(ti, { op: q * (1 - o), blur: (1 - q) * 10 });
          fx(sub, { op: ease.outCubic(seg(t, 0.8, 1.3)) * (1 - o) });
        },
      };
    },
  };

  const lx_numeral = {
    label: "Gold numeral ring",
    defaults: { number: "III", label: "the third rule", y: 0.34 },
    mount(root, p) {
      const Y = 1920 * p.y, R = 170;
      const s = document.createElementNS(NS, "svg"); s.setAttribute("width", "1080"); s.setAttribute("height", "1920");
      s.style.cssText = "position:absolute;left:0;top:0;overflow:visible;filter:drop-shadow(0 0 14px rgba(230,190,100,.5));";
      s.innerHTML = `<defs><linearGradient id="lxg${++grainId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c9"/><stop offset=".5" stop-color="#c9973e"/><stop offset="1" stop-color="#f6dc8c"/></linearGradient></defs><circle cx="540" cy="${Y}" r="${R}" fill="rgba(0,0,0,.55)" stroke="url(#lxg${grainId})" stroke-width="6" transform="rotate(-90 540 ${Y})"/>`;
      root.appendChild(s);
      const circ = s.querySelector("circle"), len = 2 * Math.PI * R; circ.setAttribute("stroke-dasharray", len);
      const num = el("div", `position:absolute;left:0;right:0;top:${Y - 80}px;text-align:center;font:700 150px/1 ${PF};${goldText}`, root, esc(p.number));
      const lab = el("div", `position:absolute;left:0;right:0;top:${Y + R + 40}px;text-align:center;font:italic 400 58px ${PF};color:#f5ecd9;text-shadow:0 2px 16px rgba(0,0,0,.6);`, root, esc(p.label));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.4);
          circ.setAttribute("stroke-dashoffset", len * (1 - ease.inOutCubic(seg(t, 0, 0.8))));
          s.style.opacity = 1 - o;
          const q = ease.outBack(seg(t, 0.4, 0.8)); fx(num, { op: clamp(q) * (1 - o), s: Math.max(0, lerp(0.6, 1, clamp(q))) });
          fx(lab, { op: ease.outCubic(seg(t, 0.8, 1.2)) * (1 - o) });
        },
      };
    },
  };

  MG.register("luxury_dark", "Luxury dark", { lx_card_stack, lx_gold_word, lx_statement, lx_divider_title, lx_numeral });

  /* =================================================================
     REALTOR HUD: white outline boxes, callouts, checklists, price tags
     ================================================================= */
  const RH = "'Inter'" + HI, GREEN = "#22c55e";

  const rh_outline_box = {
    label: "Outline box",
    defaults: { x: 0.18, y: 0.30, w: 0.64, h: 0.22, label: "New roof · 2025" },
    mount(root, p) {
      const X = 1080 * p.x, Y = 1920 * p.y, W = 1080 * p.w, H = 1920 * p.h;
      const r = outlineRect(root, X, Y, W, H, "#fff", 6, 10);
      r.svg.style.filter = "drop-shadow(0 0 8px rgba(0,0,0,.5))";
      const corners = [[X, Y], [X + W, Y], [X, Y + H], [X + W, Y + H]].map(([cx, cy]) => el("div", `position:absolute;left:${cx - 14}px;top:${cy - 14}px;width:28px;height:28px;border-radius:50%;background:#fff;box-shadow:0 0 0 6px rgba(255,255,255,.3);`, root));
      const lab = el("div", `position:absolute;left:${X}px;top:${Y - 92}px;padding:14px 28px;border-radius:14px;background:#fff;color:#111;font:700 42px ${RH};white-space:nowrap;box-shadow:0 10px 30px rgba(0,0,0,.3);`, root, esc(p.label));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3); r.draw(ease.inOutCubic(seg(t, 0, 0.7)) * (1 - o));
          corners.forEach((c, i) => fx(c, { s: Math.max(0, ease.outBack(seg(t, 0.1 + i * 0.08, 0.35 + i * 0.08))) * (1 - o) }));
          const q = ease.outBack(seg(t, 0.5, 0.8)); fx(lab, { op: clamp(q) * (1 - o), y: lerp(20, 0, clamp(q)), s: lerp(0.8, 1, clamp(q)) });
        },
      };
    },
  };

  const rh_callout = {
    label: "Leader callout",
    defaults: { x: 0.30, y: 0.42, label: "Italian marble", side: "right" },
    mount(root, p) {
      const X = 1080 * p.x, Y = 1920 * p.y, R = p.side !== "left", ex = R ? X + 240 : X - 240, ey = Y - 160;
      const dot = el("div", `position:absolute;left:${X - 18}px;top:${Y - 18}px;width:36px;height:36px;border-radius:50%;background:#fff;`, root);
      const ring = el("div", `position:absolute;left:${X - 18}px;top:${Y - 18}px;width:36px;height:36px;border-radius:50%;border:4px solid #fff;`, root);
      const s = document.createElementNS(NS, "svg"); s.setAttribute("width", "1080"); s.setAttribute("height", "1920"); s.style.cssText = "position:absolute;left:0;top:0;overflow:visible;filter:drop-shadow(0 0 6px rgba(0,0,0,.5));";
      s.innerHTML = `<polyline points="${X},${Y} ${ex},${ey} ${ex + (R ? 60 : -60)},${ey}" fill="none" stroke="#fff" stroke-width="5"/>`; root.appendChild(s);
      const pl = s.firstChild; pl.setAttribute("stroke-dasharray", 600); pl.setAttribute("stroke-dashoffset", 600);
      const lab = el("div", `position:absolute;top:${ey - 40}px;${R ? `left:${ex + 70}px` : `right:${1080 - ex + 70}px`};padding:12px 26px;border-radius:12px;background:rgba(0,0,0,.6);backdrop-filter:blur(8px);border:2px solid #fff;color:#fff;font:600 42px ${RH};white-space:nowrap;`, root, esc(p.label));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3);
          fx(dot, { op: 1 - o, s: Math.max(0, ease.outBack(seg(t, 0, 0.25))) });
          const pulse = (t * 1.2) % 1; fx(ring, { op: (1 - pulse) * (1 - o), s: 1 + pulse * 1.8 });
          pl.setAttribute("stroke-dashoffset", 600 * (1 - ease.inOutCubic(seg(t, 0.2, 0.6)))); s.style.opacity = 1 - o;
          const q = ease.outCubic(seg(t, 0.55, 0.85)); fx(lab, { op: q * (1 - o), x: lerp(R ? -20 : 20, 0, q) });
        },
      };
    },
  };

  const rh_checklist = {
    label: "Feature checklist",
    defaults: { title: "Every box checked", items: ["Sea-facing balcony", "2 covered parking", "Clubhouse + pool"], y: 0.66 },
    mount(root, p) {
      const c = el("div", `position:absolute;left:90px;right:90px;top:${1920 * p.y - 220}px;padding:46px 52px;border-radius:32px;background:rgba(10,12,14,.62);backdrop-filter:blur(16px);border:2px solid rgba(255,255,255,.25);color:#fff;`, root);
      const ti = el("div", `font:800 54px ${RH};margin-bottom:22px;`, c, esc(p.title));
      const rows = (p.items || []).slice(0, 5).map(s => {
        const r = el("div", `display:flex;align-items:center;gap:24px;padding:12px 0;font:500 46px ${RH};`, c);
        const b = el("div", "flex:none;width:58px;height:58px;border-radius:14px;border:3px solid #fff;display:grid;place-items:center;", r);
        const tk = el("div", "", b, icon("check", 40, "#fff", 3.4)); el("span", "", r, esc(s));
        return { r, b, tk };
      });
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3), q = ease.outCubic(seg(t, 0, 0.35));
          fx(c, { op: q * (1 - o), y: lerp(60, 0, q) });
          const span = Math.max(0.3, (dur - 1.1) / Math.max(rows.length, 1));
          rows.forEach((x, i) => {
            const st = 0.35 + i * span; fx(x.r, { op: ease.outCubic(seg(t, st, st + 0.3)), x: lerp(-24, 0, ease.outCubic(seg(t, st, st + 0.3))) });
            const qt = ease.outBack(seg(t, st + 0.2, st + 0.45)); fx(x.tk, { s: Math.max(0, qt) });
            x.b.style.background = qt > 0.5 ? GREEN : "transparent"; x.b.style.borderColor = qt > 0.5 ? GREEN : "#fff";
          });
        },
      };
    },
  };

  const rh_price_tag = {
    label: "Price tag",
    defaults: { price: "₹1.2 Cr", sub: "3 BHK · Bandra West", y: 0.80 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "text-align:center;");
      const pr = el("div", `display:inline-block;padding:20px 56px;border-radius:999px;background:#fff;color:#111;font:900 110px/1 ${RH};letter-spacing:-3px;box-shadow:0 18px 40px rgba(0,0,0,.35);`, box, esc(p.price));
      const sub = el("div", `margin-top:22px;font:600 46px ${RH};color:#fff;text-shadow:0 2px 14px rgba(0,0,0,.6);`, box, esc(p.sub));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3), q = ease.outBack(seg(t, 0, 0.4));
          fx(pr, { op: seg(t, 0, 0.06) * (1 - o), s: Math.max(0, lerp(0.5, 1, clamp(q))) * (1 - o * 0.2) });
          fx(sub, { op: ease.outCubic(seg(t, 0.3, 0.6)) * (1 - o) });
        },
      };
    },
  };

  const rh_spec_row = {
    label: "Spec chips",
    defaults: { items: [{ icon: "star", text: "3 Beds" }, { icon: "check", text: "2 Baths" }, { icon: "clock", text: "1,450 sq ft" }], y: 0.88 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "width:1020px;display:flex;flex-wrap:wrap;justify-content:center;gap:16px;");
      const cs = (p.items || []).slice(0, 4).map(it => {
        const o = typeof it === "string" ? { icon: "check", text: it } : it;
        return el("div", `display:flex;align-items:center;gap:14px;padding:16px 28px;border-radius:18px;background:rgba(255,255,255,.92);color:#111;font:700 40px ${RH};white-space:nowrap;`, box, icon(o.icon, 40, "#111", 2.4) + esc(o.text));
      });
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3);
          cs.forEach((c, i) => { const q = ease.outBack(seg(t, i * 0.1, i * 0.1 + 0.35)); fx(c, { op: seg(t, i * 0.1, i * 0.1 + 0.05) * (1 - o), y: lerp(40, 0, clamp(q)), s: lerp(0.7, 1, clamp(q)) }); });
        },
      };
    },
  };

  MG.register("realtor_hud", "Realtor HUD", { rh_outline_box, rh_callout, rh_checklist, rh_price_tag, rh_spec_row });
})();
