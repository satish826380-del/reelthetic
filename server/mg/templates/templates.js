/*
  Motion-graphic templates for 9:16 talking-head reels.
  Style taken from two reference reels: glowing keyword captions, "#1" number
  stacks, split-screen inserts with a wavy edge, popping glass icons and a
  paper-desk B-roll card.

  Every template is a pure function of time: update(t, dur) draws the frame
  for local time t (seconds since the item started). That makes it safe to
  render frame by frame in a headless browser (Puppeteer / Playwright) or to
  port 1:1 to Remotion (use frame / fps as t).

  Stage size is 1080 x 1920. All pixel values below are at that size.
*/
(function (global) {
  "use strict";

  /* ---------- helpers ---------- */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const ease = {
    outCubic: p => 1 - Math.pow(1 - p, 3),
    inCubic: p => p * p * p,
    inOutCubic: p => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    outBack: p => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); },
    outExpo: p => (p === 1 ? 1 : 1 - Math.pow(2, -10 * p)),
  };
  // 0 -> 1 on entry, 1 -> 0 on exit
  const inOut = (t, dur, inLen = 0.35, outLen = 0.25) =>
    Math.min(seg(t, 0, inLen), 1 - seg(t, dur - outLen, dur));

  const el = (tag, css, parent, html) => {
    const n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (html != null) n.innerHTML = html;
    if (parent) parent.appendChild(n);
    return n;
  };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const PALETTES = {
    gold: { fill: "#ffd84a", glow: "255,190,40", grad: "linear-gradient(180deg,#fff3a8 0%,#ffd84a 45%,#ffad1f 100%)" },
    pink: { fill: "#ff8be0", glow: "214,96,255", grad: "linear-gradient(90deg,#ffb3ec 0%,#ff6fd8 45%,#a86bff 100%)" },
    blue: { fill: "#6fd3ff", glow: "60,150,255", grad: "linear-gradient(180deg,#d6f4ff 0%,#6fd3ff 45%,#2f7bff 100%)" },
    white: { fill: "#ffffff", glow: "255,255,255", grad: "linear-gradient(180deg,#ffffff,#dfe6ee)" },
  };
  const pal = name => PALETTES[name] || PALETTES.gold;

  /* Generic line icons (no brand logos). viewBox 0 0 24 24 */
  const ICONS = {
    question: '<path d="M9.1 9a3 3 0 1 1 4.2 2.7c-.8.4-1.3 1.1-1.3 2V15" /><circle cx="12" cy="18.5" r=".6" fill="currentColor"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a2 2 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>',
    spark: '<path d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    play: '<path d="M8 5v14l11-7z"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
    cross: '<path d="M6 6l12 12M18 6L6 18"/>',
  };
  const icon = (name, size, color, stroke = 1.8) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.spark}</svg>`;

  /* ======================================================================
     1. keyword_glow
     Small lead line + one big glowing keyword at chest height.
     props: { lead, keyword, color: gold|pink|blue|white, y: 0..1 }
     ====================================================================== */
  const keyword_glow = {
    label: "Keyword glow",
    defaults: { lead: "and then it took", keyword: "Editing", color: "gold", y: 0.70 },
    mount(root, p) {
      const c = pal(p.color);
      const box = el("div", `position:absolute;left:0;right:0;top:${p.y * 100}%;transform:translateY(-50%);text-align:center;`, root);
      const lead = el("div", "font:500 44px/1.1 'Inter',sans-serif;color:rgba(255,255,255,.78);letter-spacing:.2px;text-shadow:0 2px 12px rgba(0,0,0,.55);margin-bottom:6px;", box, esc(p.lead));
      const kw = el("div", "font:900 150px/1 'Montserrat',sans-serif;letter-spacing:-2px;white-space:nowrap;", box);
      const letters = [...String(p.keyword)].map(ch =>
        el("span", `display:inline-block;color:${c.fill};will-change:transform,filter,opacity;`, kw, ch === " " ? "&nbsp;" : esc(ch)));
      return {
        update(t, dur) {
          const vis = inOut(t, dur, 0.3, 0.25);
          lead.style.opacity = ease.outCubic(seg(t, 0, 0.25)) * (1 - seg(t, dur - 0.25, dur));
          lead.style.transform = `translateY(${lerp(18, 0, ease.outCubic(seg(t, 0, 0.3)))}px)`;
          const n = letters.length, step = Math.min(0.06, 0.45 / Math.max(n, 1));
          const pulse = 0.85 + 0.15 * Math.sin(t * 5);
          letters.forEach((s, i) => {
            const p1 = ease.outBack(seg(t, 0.12 + i * step, 0.12 + i * step + 0.32));
            const blur = lerp(14, 0, seg(t, 0.12 + i * step, 0.12 + i * step + 0.3));
            s.style.opacity = clamp(p1) * (1 - seg(t, dur - 0.22, dur));
            s.style.transform = `translateY(${lerp(40, 0, p1)}px) scale(${lerp(1.45, 1, p1)})`;
            s.style.filter = `blur(${blur + seg(t, dur - 0.22, dur) * 10}px)`;
            s.style.textShadow = `0 0 ${18 * pulse}px rgba(${c.glow},.95),0 0 ${55 * pulse}px rgba(${c.glow},.65),0 0 ${120 * pulse}px rgba(${c.glow},.35)`;
          });
          box.style.opacity = vis > 0 ? 1 : 0;
        },
      };
    },
  };

  /* ======================================================================
     2. number_stack
     Big "#1" slams in, title wipes in with a gradient and a light sweep.
     props: { number, title, color, y }
     ====================================================================== */
  const number_stack = {
    label: "Number stack",
    defaults: { number: "#1", title: "PROMPT ENGINEERING", color: "gold", y: 0.72 },
    mount(root, p) {
      const c = pal(p.color);
      const row = el("div", `position:absolute;left:60px;right:60px;top:${p.y * 100}%;transform:translateY(-50%);display:flex;align-items:center;justify-content:center;gap:26px;`, root);
      const num = el("div", "font:900 190px/0.9 'Montserrat',sans-serif;color:#fff;letter-spacing:-6px;text-shadow:0 6px 0 rgba(0,0,0,.25),0 0 40px rgba(255,255,255,.35);", row, esc(p.number));
      const words = String(p.title).split(" ");
      const half = Math.ceil(words.length / 2);
      const lines = words.length > 1 ? [words.slice(0, half).join(" "), words.slice(half).join(" ")] : [p.title];
      const tbox = el("div", "position:relative;display:flex;flex-direction:column;align-items:flex-start;", row);
      const tl = lines.map(l => el("div", `font:900 84px/0.98 'Montserrat',sans-serif;text-transform:uppercase;letter-spacing:-1px;background:${c.grad};-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 18px rgba(${c.glow},.55)) drop-shadow(0 4px 0 rgba(0,0,0,.3));white-space:nowrap;`, tbox, esc(l)));
      const shine = el("div", "position:absolute;inset:-10px -40px;background:linear-gradient(105deg,transparent 40%,rgba(255,255,255,.85) 50%,transparent 60%);mix-blend-mode:overlay;pointer-events:none;", tbox);
      return {
        update(t, dur) {
          const out = seg(t, dur - 0.25, dur);
          const pn = ease.outBack(seg(t, 0, 0.35));
          num.style.opacity = clamp(seg(t, 0, 0.12)) * (1 - out);
          num.style.transform = `scale(${lerp(2.2, 1, pn)}) rotate(${lerp(-12, 0, pn)}deg)`;
          tl.forEach((n, i) => {
            const pw = ease.outExpo(seg(t, 0.22 + i * 0.12, 0.62 + i * 0.12));
            n.style.clipPath = `inset(0 ${100 - pw * 100}% 0 0)`;
            n.style.transform = `translateX(${lerp(-30, 0, pw)}px)`;
            n.style.opacity = 1 - out;
          });
          const ps = seg(t, 0.7, 1.3);
          shine.style.transform = `translateX(${lerp(-120, 120, ps)}%)`;
          shine.style.opacity = ps > 0 && ps < 1 ? 1 : 0;
          row.style.transform = `translateY(-50%) scale(${1 - out * 0.08})`;
        },
      };
    },
  };

  /* ======================================================================
     3. split_wave
     A panel slides down over the top of the frame (screenshot or a typed
     chat box) with an animated wavy edge; the speaker stays visible below.
     props: { image, heading, text, split: 0..1, waveColor }
     ====================================================================== */
  const split_wave = {
    label: "Split wave",
    defaults: { image: "", heading: "How can I help?", text: "Can you help me find a good book to read?", split: 0.56, waveColor: "#ffe21a" },
    mount(root, p) {
      const H = 1920 * p.split;
      const wrap = el("div", `position:absolute;left:0;top:0;width:1080px;height:${H + 60}px;overflow:hidden;`, root);
      const panel = el("div", `position:absolute;left:0;top:0;width:1080px;height:${H}px;background:#f6f6f4;overflow:hidden;`, wrap);
      let typed = null, caret = null;
      if (p.image) {
        el("img", "width:100%;height:100%;object-fit:cover;display:block;", panel).src = p.image;
      } else {
        el("div", "position:absolute;right:70px;top:120px;font:700 96px/1 'Inter',sans-serif;color:#111;", panel, esc(p.heading));
        const card = el("div", "position:absolute;left:60px;right:60px;top:300px;padding:44px 48px 36px;border-radius:44px;background:#fff;box-shadow:0 18px 50px rgba(0,0,0,.12);border:2px solid #ececec;", panel);
        const line = el("div", "font:500 50px/1.3 'Inter',sans-serif;color:#1b1b1b;min-height:66px;", card);
        typed = el("span", "", line); caret = el("span", "display:inline-block;width:4px;height:52px;background:#111;margin-left:4px;vertical-align:-8px;", line);
        el("div", "display:flex;gap:34px;margin-top:40px;color:#555;", card, [icon("chat", 46, "#555"), icon("code", 46, "#555"), icon("spark", 46, "#555")].join(""));
        el("div", "position:absolute;left:60px;top:" + (H - 210) + "px;display:flex;gap:24px;font:600 40px 'Inter',sans-serif;color:#333;", panel,
          `<span style="padding:18px 30px;border-radius:999px;background:#fff;border:2px solid #e6e6e6">${icon("bulb", 38, "#e7b400")} Brainstorm</span><span style="padding:18px 30px;border-radius:999px;background:#fff;border:2px solid #e6e6e6">${icon("code", 38, "#4a6cff")} Code</span>`);
      }
      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("width", "1080"); svg.setAttribute("height", "120"); svg.setAttribute("viewBox", "0 0 1080 120");
      svg.style.cssText = `position:absolute;left:0;top:${H - 60}px;overflow:visible;`;
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("fill", "none"); path.setAttribute("stroke", p.waveColor); path.setAttribute("stroke-width", "22"); path.setAttribute("stroke-linecap", "round");
      svg.appendChild(path); wrap.appendChild(svg);
      const fill = document.createElementNS(svgNS, "path");
      fill.setAttribute("fill", "#f6f6f4"); svg.insertBefore(fill, path);
      const wave = (phase, amp) => {
        let d = "", f = "M0,0 ";
        for (let x = 0; x <= 1080; x += 20) {
          const y = 60 + Math.sin(x / 1080 * Math.PI * 6 + phase) * amp;
          d += (x ? "L" : "M") + x + "," + y.toFixed(1) + " ";
          f += "L" + x + "," + y.toFixed(1) + " ";
        }
        path.setAttribute("d", d); fill.setAttribute("d", f + "L1080,0 Z");
      };
      return {
        update(t, dur) {
          const pin = ease.outCubic(seg(t, 0, 0.45)), pout = ease.inCubic(seg(t, dur - 0.35, dur));
          wrap.style.transform = `translateY(${lerp(-(H + 80), 0, pin) - pout * (H + 80)}px)`;
          wave(t * 4, 16 + 10 * (1 - pin));
          if (typed) {
            const chars = Math.floor(String(p.text).length * seg(t, 0.5, Math.max(0.6, dur * 0.65)));
            typed.textContent = String(p.text).slice(0, chars);
            caret.style.opacity = Math.floor(t * 2.5) % 2 ? 0 : 1;
          }
        },
      };
    },
  };

  /* ======================================================================
     4. icon_pop
     Glass circles with icons pop in one after another and float.
     props: { icons: [name|text], layout: row|arc, y, label }
     ====================================================================== */
  const icon_pop = {
    label: "Icon pop",
    defaults: { icons: ["question", "question", "question"], layout: "row", y: 0.82, label: "", tint: "blue" },
    mount(root, p) {
      const c = pal(p.tint);
      const list = (p.icons && p.icons.length ? p.icons : ["spark"]).slice(0, 6);
      const n = list.length, size = n > 4 ? 170 : 210, gap = 46;
      const total = n * size + (n - 1) * gap;
      const items = list.map((name, i) => {
        let x, y;
        if (p.layout === "arc") {
          const a = lerp(-62, 62, n === 1 ? 0.5 : i / (n - 1)) * Math.PI / 180;
          x = 540 + Math.sin(a) * 400 - size / 2; y = 1920 * p.y - Math.cos(a) * 260 - size / 2;
        } else { x = 540 - total / 2 + i * (size + gap); y = 1920 * p.y - size / 2; }
        const b = el("div", `position:absolute;left:${x}px;top:${y}px;width:${size}px;height:${size}px;border-radius:50%;display:grid;place-items:center;
          background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.55),rgba(255,255,255,.12) 45%,rgba(20,30,60,.35));
          border:4px solid rgba(255,255,255,.75);box-shadow:0 0 0 6px rgba(${c.glow},.35),0 0 50px rgba(${c.glow},.6),inset 0 -10px 30px rgba(0,0,0,.35);
          backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);`, root,
          ICONS[name] ? icon(name, size * 0.58, "#fff", 2.4) : `<span style="font:900 ${size * 0.55}px/1 'Montserrat',sans-serif;color:#fff;text-shadow:0 0 20px rgba(${c.glow},1)">${esc(name)}</span>`);
        return b;
      });
      const label = p.label ? el("div", `position:absolute;left:0;right:0;top:${1920 * p.y + size / 2 + 40}px;text-align:center;font:800 60px 'Montserrat',sans-serif;color:#fff;text-shadow:0 0 24px rgba(${c.glow},.9);`, root, esc(p.label)) : null;
      return {
        update(t, dur) {
          const out = seg(t, dur - 0.3, dur);
          items.forEach((b, i) => {
            const st = 0.05 + i * 0.13;
            const pi = ease.outBack(seg(t, st, st + 0.38));
            const po = ease.inCubic(seg(t, dur - 0.3 + i * 0.03, dur));
            const bob = Math.sin(t * 2.4 + i * 1.3) * 10;
            b.style.opacity = seg(t, st, st + 0.08) * (1 - po);
            b.style.transform = `translateY(${bob + lerp(60, 0, clamp(pi))}px) scale(${Math.max(0, pi) * (1 - po * 0.6)}) rotate(${lerp(-25, 0, clamp(pi)) + Math.sin(t * 1.7 + i) * 3}deg)`;
          });
          if (label) { const pl = ease.outCubic(seg(t, 0.35, 0.7)); label.style.opacity = pl * (1 - out); label.style.transform = `translateY(${lerp(20, 0, pl)}px)`; }
        },
      };
    },
  };

  /* ======================================================================
     5. paper_card
     Full-frame B-roll: warm paper desk with window light, a card drops in
     with an icon or image, and a caption underneath.
     props: { icon, image, caption, accent }
     ====================================================================== */
  const paper_card = {
    label: "Paper card",
    defaults: { icon: "bulb", image: "", caption: "brainstorm what they are", accent: "#f2b705" },
    mount(root, p) {
      const bg = el("div", `position:absolute;inset:0;overflow:hidden;
        background:radial-gradient(120% 80% at 70% 10%,#fbf3e4 0%,#eadcc3 55%,#d8c6a6 100%);`, root);
      el("div", `position:absolute;inset:-20%;background:repeating-linear-gradient(115deg,rgba(255,255,255,0) 0 140px,rgba(255,255,255,.35) 140px 230px,rgba(255,255,255,0) 230px 300px);filter:blur(28px);opacity:.8;`, bg);
      const leaf = el("div", "position:absolute;right:-80px;top:180px;width:360px;height:360px;opacity:.75;filter:blur(1px);", bg,
        `<svg viewBox="0 0 100 100" width="360" height="360"><g fill="#6f8f4e"><ellipse cx="40" cy="30" rx="18" ry="9" transform="rotate(-30 40 30)"/><ellipse cx="62" cy="48" rx="18" ry="9" transform="rotate(20 62 48)"/><ellipse cx="38" cy="66" rx="18" ry="9" transform="rotate(-15 38 66)"/></g><path d="M90 10 Q55 50 20 95" stroke="#56703b" stroke-width="2" fill="none"/></svg>`);
      const card = el("div", `position:absolute;left:190px;top:420px;width:700px;height:860px;border-radius:26px;background:#fffdf8;
        box-shadow:0 40px 80px rgba(80,55,20,.28),0 8px 18px rgba(80,55,20,.18);display:grid;place-items:center;overflow:hidden;`, bg);
      let glow = null;
      if (p.image) { const im = el("img", "width:100%;height:100%;object-fit:cover;", card); im.src = p.image; }
      else {
        glow = el("div", `position:absolute;width:520px;height:520px;border-radius:50%;background:radial-gradient(circle,${p.accent}88,transparent 65%);`, card);
        el("div", "position:relative;", card, icon(p.icon, 420, "#2b2b2b", 1.4));
        el("div", "position:absolute;left:40px;top:40px;width:110px;height:14px;border-radius:7px;background:#e9e1d2;", card);
        el("div", "position:absolute;left:40px;top:66px;width:70px;height:14px;border-radius:7px;background:#efe8dc;", card);
      }
      const tape = el("div", "position:absolute;left:470px;top:385px;width:150px;height:62px;background:rgba(240,228,190,.85);transform:rotate(-6deg);box-shadow:0 2px 6px rgba(0,0,0,.1);", bg);
      const cap = el("div", `position:absolute;left:80px;right:80px;top:1380px;text-align:center;font:800 74px/1.15 'Montserrat',sans-serif;color:#3a2a12;text-wrap:balance;`, bg,
        `<span style="background:linear-gradient(transparent 58%,${p.accent}aa 58%);padding:0 10px">${esc(p.caption)}</span>`);
      return {
        update(t, dur) {
          const pin = ease.outCubic(seg(t, 0, 0.3)), out = seg(t, dur - 0.3, dur);
          bg.style.opacity = pin * (1 - out);
          bg.style.transform = `scale(${lerp(1.06, 1, ease.outCubic(seg(t, 0, dur)))})`;
          const pc = ease.outBack(seg(t, 0.12, 0.62));
          card.style.transform = `translateY(${lerp(-1300, 0, clamp(pc))}px) rotate(${lerp(-14, -2.5, pc)}deg) scale(${lerp(1.1, 1, pc)})`;
          tape.style.opacity = seg(t, 0.55, 0.7);
          tape.style.transform = `rotate(-6deg) scale(${lerp(1.4, 1, ease.outCubic(seg(t, 0.55, 0.75)))})`;
          if (glow) glow.style.opacity = 0.55 + 0.45 * Math.sin(t * 3) * seg(t, 0.6, 0.9);
          const pcap = ease.outCubic(seg(t, 0.6, 1.0));
          cap.style.opacity = pcap; cap.style.transform = `translateY(${lerp(40, 0, pcap)}px)`;
          leaf.style.transform = `rotate(${Math.sin(t * 1.3) * 3}deg)`;
        },
      };
    },
  };

  const TEMPLATES = { keyword_glow, number_stack, split_wave, icon_pop, paper_card };
  // Each style pack owns its own effects. The plan's "style" picks the pack.
  const STYLES = {
    glow: { label: "Glow", templates: ["keyword_glow", "number_stack", "split_wave", "icon_pop", "paper_card"] },
  };
  function register(style, styleLabel, defs) {
    STYLES[style] = STYLES[style] || { label: styleLabel, templates: [] };
    for (const [name, def] of Object.entries(defs)) {
      TEMPLATES[name] = def;
      if (!STYLES[style].templates.includes(name)) STYLES[style].templates.push(name);
    }
  }

  // Measure the settled type once, including overflowing glyphs and inline icons.
  // Keep the same transform throughout the entrance, hold and exit.
  function fitHighlight(layer, api, duration) {
    api.update(duration * 0.6, duration);
    const rects = Array.from(layer.querySelectorAll("svg, img, polyline, [data-graphic]"), n => n.getBoundingClientRect())
      .filter(r => r.width > 0 && r.height > 0 && r.height < 1800);
    const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walker.nextNode()) {
      if (!walker.currentNode.textContent.trim()) continue;
      range.selectNodeContents(walker.currentNode);
      rects.push(...range.getClientRects());
    }
    if (!rects.length) return;
    const left = Math.min(...rects.map(r => r.left)), right = Math.max(...rects.map(r => r.right));
    const top = Math.min(...rects.map(r => r.top)), bottom = Math.max(...rects.map(r => r.bottom));
    const k = Math.min(1.45, Math.max(1, 660 / (right - left)), 890 / (right - left), 760 / (bottom - top));
    const x = 540 - k * (left + right) / 2;
    const y = Math.max(370, 130 + k * (bottom - top) / 2) - k * (top + bottom) / 2;
    layer.style.transformOrigin = "0 0";
    layer.style.transform = "translate(" + x + "px," + y + "px) scale(" + k + ")";
  }

  /* ---------- timeline engine ----------
     const tl = MG.timeline(stageEl, plan);   // plan = { items: [...] }
     tl.seek(seconds);                        // draws that exact frame
  */
  function timeline(stage, plan) {
    const items = (plan.items || [])
      .filter(it => TEMPLATES[it.template] && it.end > it.start)
      .sort((a, b) => a.start - b.start)
      .map((it, i) => ({ ...it, z: it.template === "paper_card" ? 5 : it.template === "split_wave" ? 10 : 20 + i, live: null }));
    function seek(t) {
      for (const it of items) {
        const on = t >= it.start && t < it.end;
        if (on && !it.live) {
          const layer = el("div", `position:absolute;inset:0;pointer-events:none;z-index:${it.z};`, stage);
          const props = { ...TEMPLATES[it.template].defaults, ...(it.props || {}) };
          const content = plan.safeLayout ? el("div", "position:absolute;inset:0;", layer) : layer;
          const api = TEMPLATES[it.template].mount(content, props);
          if (plan.safeLayout) {
            layer.style.maskImage = "linear-gradient(#000 49%,transparent 56%)";
            layer.style.background = "linear-gradient(#0006,transparent 46%)";
            content.style.filter = "drop-shadow(0 5px 10px #0007)";
            if (it.template.startsWith("mn_")) {
              layer.style.background = "linear-gradient(#fffdf6,#eee9dc 41%,transparent 56%)";
              content.style.filter = "none";
            }
            if (plan.aspect) {
              if (!it.template.startsWith("mn_")) layer.style.background = "none";
              layer.style.maskImage += ",linear-gradient(90deg,transparent,#000 8% 92%,transparent)";
              layer.style.maskComposite = "intersect";
            }
            fitHighlight(content, api, it.end - it.start);
          }
          it.live = { layer, api };
        }
        if (!on && it.live) { it.live.layer.remove(); it.live = null; }
        if (it.live) {
          if (plan.safeLayout) it.live.layer.style.opacity = inOut(t - it.start, it.end - it.start, 0.16, 0.25);
          it.live.api.update(t - it.start, it.end - it.start);
        }
      }
    }
    function destroy() { items.forEach(it => { if (it.live) it.live.layer.remove(); it.live = null; }); }
    const duration = items.reduce((m, it) => Math.max(m, it.end), 0);
    return { seek, destroy, duration, items };
  }

  /* ---------- plan validation (use the same rules on your server) ---------- */
  function validate(plan, videoLength = Infinity) {
    const errors = [], kept = [];
    if (!plan || !Array.isArray(plan.items)) return { ok: false, errors: ["plan.items must be an array"], plan: { items: [] } };
    let lastFx = -Infinity, lastTpl = null;
    const allowed = STYLES[plan.style] ? STYLES[plan.style].templates : Object.keys(TEMPLATES);
    if (plan.style && !STYLES[plan.style]) errors.push(`unknown style "${plan.style}"`);
    [...plan.items].sort((a, b) => a.start - b.start).forEach((it, i) => {
      if (!TEMPLATES[it.template]) return errors.push(`item ${i}: unknown template "${it.template}"`);
      if (!allowed.includes(it.template)) return errors.push(`item ${i}: "${it.template}" is not in style "${plan.style}"`);
      if (!(typeof it.start === "number" && typeof it.end === "number" && it.end > it.start)) return errors.push(`item ${i}: bad start/end`);
      if (it.start < 0 || it.end > videoLength) return errors.push(`item ${i}: outside video length`);
      if (!TEMPLATES[it.template].caption && !TEMPLATES[it.template].free) {   // captions and overlays may run alongside
        if (it.start - lastFx < 2.5 && lastFx !== -Infinity) errors.push(`item ${i}: less than 2.5s after previous effect (kept)`);
        if (it.template === lastTpl) errors.push(`item ${i}: same template twice in a row (kept)`);
        lastFx = it.start; lastTpl = it.template;
      }
      kept.push(it);
    });
    return { ok: errors.length === 0, errors, plan: { ...plan, items: kept } };
  }

  const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  global.MG = {
    TEMPLATES, STYLES, register, timeline, validate,
    ICONS: Object.keys(ICONS), PALETTES: Object.keys(PALETTES),
    ease, seg, clamp, lerp,
    util: {
      el, esc, icon, inOut, pal, ICONS,
      // set opacity / move / scale / rotate / blur in one call
      fx(n, o = {}) {
        if (o.op != null) n.style.opacity = clamp(o.op);
        n.style.transform = `translate(${o.x || 0}px,${o.y || 0}px) scale(${o.s ?? 1}) rotate(${o.r || 0}deg)`;
        if (o.blur != null) n.style.filter = `blur(${Math.max(0, o.blur)}px)`;
      },
      // one inline-block span per item (letters or words)
      spans(parent, parts, css = "") {
        return parts.map(w => el("span", "display:inline-block;white-space:pre;" + css, parent, esc(w)));
      },
      words: s => String(s ?? "").split(/\s+/).filter(Boolean),
      chars: s => Array.from(graphemes.segment(String(s ?? "")), part => part.segment),
      // absolutely positioned box centred on (x, y) in stage pixels
      center(parent, x, y, css = "") {
        const o = el("div", `position:absolute;left:${x}px;top:${y}px;width:0;height:0;`, parent);
        return el("div", "position:absolute;left:0;top:0;width:max-content;max-width:1020px;transform:translate(-50%,-50%);" + css, o);
      },
      // SVG rectangle whose outline draws on with draw(p 0..1)
      outlineRect(parent, x, y, w, h, color = "#fff", width = 6, radius = 0) {
        const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
        svg.setAttribute("width", w + width * 2); svg.setAttribute("height", h + width * 2);
        svg.style.cssText = `position:absolute;left:${x - width}px;top:${y - width}px;overflow:visible;`;
        const r = document.createElementNS(ns, "rect");
        r.setAttribute("x", width); r.setAttribute("y", width); r.setAttribute("width", w); r.setAttribute("height", h); r.setAttribute("rx", radius);
        r.setAttribute("fill", "none"); r.setAttribute("stroke", color); r.setAttribute("stroke-width", width);
        const len = 2 * (w + h); r.setAttribute("stroke-dasharray", len); r.setAttribute("stroke-dashoffset", len);
        svg.appendChild(r); parent.appendChild(svg);
        return { svg, draw: p => r.setAttribute("stroke-dashoffset", len * (1 - clamp(p))) };
      },
      // pseudo-random but repeatable (same seed -> same number), for grain and glitch
      rand: seed => { const x = Math.sin(seed * 12.9898) * 43758.5453; return x - Math.floor(x); },
      // Devanagari fallback so Hindi text renders in every style
      HI: ",'Mukta','Noto Sans Devanagari',sans-serif",
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
