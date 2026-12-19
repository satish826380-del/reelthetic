/*
  Premium style packs C (load after styles-premium-a.js and styles-premium-b.js):
  - new packs: retro_print, mono_editorial
  - effects added to editorial_serif, pastel_pop, cinematic_doc, realtor_hud after
    comparing them with the reference reels
*/
(function () {
  "use strict";
  const U = MG.util, { el, esc, icon, fx, spans, words, chars, center, outlineRect, rand, HI } = U;
  const { ease, seg, clamp, lerp } = MG;
  const out = (t, dur, b = 0.25) => ease.inCubic(seg(t, dur - b, dur));
  const key = w => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const NS = "http://www.w3.org/2000/svg";
  let uid = 0;
  // SVG noise layer; call .tick(t) every frame to animate the grain
  const grain = (parent, opacity = 0.2, blend = "overlay", freq = 0.85) => {
    const id = "mgc-n" + (++uid), svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", "1080"); svg.setAttribute("height", "1920");
    svg.style.cssText = `position:absolute;inset:0;mix-blend-mode:${blend};opacity:${opacity};pointer-events:none;`;
    svg.innerHTML = `<filter id="${id}"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="1"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#${id})"/>`;
    parent.appendChild(svg);
    const tb = svg.querySelector("feTurbulence");
    return { svg, tick: t => tb.setAttribute("seed", Math.floor(t * 24) % 97) };
  };
  // rough "ink" edge filter for stamps and letterpress text
  const roughFilter = parent => {
    const id = "mgc-r" + (++uid), svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", "0"); svg.setAttribute("height", "0"); svg.style.position = "absolute";
    svg.innerHTML = `<filter id="${id}"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="5"/></filter>`;
    parent.appendChild(svg); return `url(#${id})`;
  };

  /* =================================================================
     EDITORIAL SERIF, new effects (reference: the "Wait," caption reel)
     ================================================================= */
  const SERIF = "'Instrument Serif','Playfair Display',serif" + HI, SANS = "'Inter'" + HI, MONO = "'JetBrains Mono','Courier New',monospace" + HI;

  const ed_serif_word = {
    label: "Big serif word",
    defaults: { word: "Wait,", x: 0.30, y: 0.30, size: 170, color: "#ffffff" },
    mount(root, p) {
      const w = center(root, 1080 * p.x, 1920 * p.y, `font:italic 400 ${p.size}px/1 ${SERIF};color:${p.color};white-space:nowrap;text-shadow:0 4px 30px rgba(0,0,0,.45),0 0 40px rgba(255,220,170,.25);`);
      w.textContent = p.word;
      return {
        update(t, dur) {
          const q = ease.outCubic(seg(t, 0, 0.6)), o = out(t, dur, 0.35);
          w.style.opacity = q * (1 - o);
          w.style.filter = `blur(${(1 - q) * 18 + o * 10}px)`;
          w.style.transform = `translate(-50%,-50%) scale(${lerp(1.18, 1, q) + t * 0.01}) translateX(${o * -30}px)`;
        },
      };
    },
  };

  const ed_mixed_stack = {
    label: "Mixed-size word stack",
    defaults: { lines: ["these words", "going"], bold: ["words", "going"], x: 0.36, y: 0.24, angle: -8 },
    mount(root, p) {
      const box = center(root, 1080 * p.x, 1920 * p.y, `transform-origin:left center;color:#fff;text-shadow:0 3px 18px rgba(0,0,0,.5);`);
      const B = new Set(words((p.bold || []).join(" ")).map(key));
      const ws = [];
      (p.lines || []).forEach(line => {
        const row = el("div", "white-space:nowrap;line-height:.95;", box);
        words(line).forEach(w => ws.push(el("span", B.has(key(w))
          ? `display:inline-block;margin-right:.25em;font:800 120px/1 ${SANS};letter-spacing:-3px;`
          : `display:inline-block;margin-right:.3em;font:400 54px/1 ${SANS};vertical-align:.6em;opacity:.9;`, row, esc(w))));
      });
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3);
          box.style.transform = `translate(-50%,-50%) rotate(${p.angle}deg)`;
          ws.forEach((n, i) => { const q = ease.outBack(seg(t, i * 0.12, i * 0.12 + 0.35)); fx(n, { op: clamp(seg(t, i * 0.12, i * 0.12 + 0.1)) * (1 - o), x: lerp(-40, 0, clamp(q)), s: lerp(0.7, 1, clamp(q)), blur: (1 - clamp(q)) * 6 }); });
        },
      };
    },
  };

  const ed_face_box = {
    label: "Face box + number",
    defaults: { x: 0.5, y: 0.30, w: 0.30, h: 0.17, label: "FACE ID · MATCH", number: "10x", color: "#ffd84a" },
    mount(root, p) {
      const X = 1080 * p.x, Y = 1920 * p.y, W = 1080 * p.w, H = 1920 * p.h, L = 60;
      const corners = [[0, 0, "left:0;top:0;border-left:5px solid #fff;border-top:5px solid #fff;"], [1, 0, "right:0;top:0;border-right:5px solid #fff;border-top:5px solid #fff;"],
        [0, 1, "left:0;bottom:0;border-left:5px solid #fff;border-bottom:5px solid #fff;"], [1, 1, "right:0;bottom:0;border-right:5px solid #fff;border-bottom:5px solid #fff;"]];
      const frame = el("div", `position:absolute;left:${X - W / 2}px;top:${Y - H / 2}px;width:${W}px;height:${H}px;`, root);
      const cs = corners.map(c => el("div", `position:absolute;width:${L}px;height:${L}px;${c[2]}filter:drop-shadow(0 0 6px rgba(0,0,0,.5));`, frame));
      const lab = el("div", `position:absolute;left:0;top:${H + 16}px;font:500 30px ${MONO};color:#fff;letter-spacing:2px;white-space:nowrap;text-shadow:0 2px 10px rgba(0,0,0,.7);`, frame, esc(p.label));
      const m = String(p.number).match(/^(\d+(?:\.\d+)?)(.*)$/);
      const num = el("div", `position:absolute;left:${W * 0.55}px;top:${-170}px;font:700 150px/1 ${MONO};color:${p.color};white-space:nowrap;text-shadow:0 0 24px ${p.color}99;`, frame);
      return {
        update(t, dur) {
          const o = out(t, dur, 0.25), q = ease.outExpo(seg(t, 0, 0.5)), sp = lerp(1.5, 1, q);
          frame.style.transform = `scale(${sp})`; frame.style.opacity = seg(t, 0, 0.1) * (1 - o);
          cs.forEach((c, i) => (c.style.opacity = Math.floor(t * 8) % 2 || t > 0.5 ? 1 : 0.4));
          fx(lab, { op: ease.outCubic(seg(t, 0.3, 0.6)) });
          const qn = ease.outCubic(seg(t, 0.4, Math.min(1.4, dur * 0.6)));
          num.textContent = m ? (Number(m[1]) * qn).toFixed(m[1].includes(".") ? 1 : 0) + m[2] : p.number;
          num.style.opacity = seg(t, 0.4, 0.5);
        },
      };
    },
  };

  const ed_bracket_note = {
    label: "Bracket note",
    defaults: { text: "end up underneath", bold: "underneath", x: 0.62, y: 0.62 },
    mount(root, p) {
      const B = new Set(words(p.bold).map(key));
      const box = center(root, 1080 * p.x, 1920 * p.y, `padding:34px 40px;text-align:center;color:#fff;text-shadow:0 2px 14px rgba(0,0,0,.6);`);
      const ws = words(p.text).map(w => el("div", B.has(key(w)) ? `font:800 74px/1.05 ${SANS};letter-spacing:-1px;` : `font:500 46px/1.15 ${SANS};`, box, esc(w)));
      const tl = el("div", "position:absolute;left:0;top:0;width:70px;height:70px;border-left:4px dashed #fff;border-top:4px dashed #fff;transform-origin:0 0;", box);
      const br = el("div", "position:absolute;right:0;bottom:0;width:70px;height:70px;border-right:4px dashed #fff;border-bottom:4px dashed #fff;transform-origin:100% 100%;", box);
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3), q = ease.outBack(seg(t, 0.1, 0.45));
          tl.style.transform = br.style.transform = `scale(${Math.max(0, q) * (1 - o)})`;
          ws.forEach((n, i) => { const qi = ease.outCubic(seg(t, 0.2 + i * 0.12, 0.5 + i * 0.12)); fx(n, { op: qi * (1 - o), y: lerp(18, 0, qi) }); });
        },
      };
    },
  };

  MG.register("editorial_serif", "Editorial serif", { ed_serif_word, ed_mixed_stack, ed_face_box, ed_bracket_note });

  /* =================================================================
     PASTEL POP, new effects (reference: the pink money explainer)
     ================================================================= */
  const MK = "'Permanent Marker'" + HI, MAG = "#ff1f8e";

  const pp_columns = {
    label: "Three-column split",
    defaults: { items: ["ANGEL INVESTOR", "VENTURE CAPITAL", "PRIVATE EQUITY"], bg: "#ffd3ea", y: 0.28 },
    mount(root, p) {
      const bg = el("div", `position:absolute;inset:0;background:${p.bg};`, root);
      const items = (p.items || []).slice(0, 4), n = items.length, cw = 1080 / n;
      const cols = items.map((s, i) => {
        const ws = words(s), top = ws[0] || "", rest = ws.slice(1).join(" ");
        const c = el("div", `position:absolute;left:${i * cw}px;top:${1920 * p.y - 120}px;width:${cw}px;text-align:center;`, bg);
        el("div", `font:400 ${Math.min(92, Math.floor((cw - 40) / (Math.max(top.length, 3) * 0.6)))}px/1 ${MK};color:#111;white-space:nowrap;`, c, esc(top));
        el("div", `font:400 ${Math.min(84, Math.floor((cw - 40) / (Math.max(rest.length, 4) * 0.6)))}px/1.05 ${MK};color:${MAG};margin-top:6px;white-space:nowrap;`, c, esc(rest));
        return c;
      });
      const lines = Array.from({ length: n - 1 }, (_, i) => el("div", `position:absolute;left:${(i + 1) * cw - 3}px;top:${1920 * p.y - 160}px;width:6px;height:1100px;background:#111;border-radius:3px;transform-origin:top;`, bg));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3); bg.style.opacity = ease.outCubic(seg(t, 0, 0.2)) * (1 - o);
          lines.forEach((l, i) => (l.style.transform = `scaleY(${ease.inOutCubic(seg(t, 0.1 + i * 0.08, 0.5 + i * 0.08))})`));
          cols.forEach((c, i) => { const q = ease.outBack(seg(t, 0.2 + i * 0.15, 0.5 + i * 0.15)); fx(c, { op: clamp(q), s: Math.max(0, q), r: (i - (n - 1) / 2) * 2 }); });
        },
      };
    },
  };

  const pp_icon_badge = {
    label: "Icon badge",
    defaults: { kind: "warning", x: 0.70, y: 0.58, size: 300 },
    mount(root, p) {
      const S = p.size, X = 1080 * p.x, Y = 1920 * p.y;
      const shapes = {
        warning: `<svg viewBox="0 0 100 90" width="${S}" height="${S * 0.9}"><path d="M50 6 L95 84 H5 Z" fill="#ff3b3b" stroke="#111" stroke-width="6" stroke-linejoin="round"/><rect x="45" y="32" width="10" height="28" rx="4" fill="#fff"/><circle cx="50" cy="70" r="6" fill="#fff"/></svg>`,
        check: `<svg viewBox="0 0 100 100" width="${S}" height="${S}"><circle cx="50" cy="50" r="44" fill="#22c55e" stroke="#111" stroke-width="6"/><path d="M28 52 L44 67 L73 35" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
        cross: `<svg viewBox="0 0 100 100" width="${S}" height="${S}"><circle cx="50" cy="50" r="44" fill="#ff3b3b" stroke="#111" stroke-width="6"/><path d="M33 33 L67 67 M67 33 L33 67" stroke="#fff" stroke-width="11" stroke-linecap="round"/></svg>`,
        money: `<svg viewBox="0 0 100 100" width="${S}" height="${S}"><circle cx="50" cy="50" r="44" fill="#ffd400" stroke="#111" stroke-width="6"/><text x="50" y="68" text-anchor="middle" font-family="Arial Black,Arial" font-size="52" font-weight="900" fill="#111">₹</text></svg>`,
      };
      const b = el("div", `position:absolute;left:${X - S / 2}px;top:${Y - S / 2}px;filter:drop-shadow(8px 10px 0 rgba(0,0,0,.25));`, root, shapes[p.kind] || shapes.warning);
      return {
        update(t, dur) {
          const o = out(t, dur, 0.25), q = ease.outBack(seg(t, 0, 0.35));
          b.style.opacity = seg(t, 0, 0.05) * (1 - o);
          b.style.transform = `scale(${Math.max(0, q) * (1 - o * 0.5)}) rotate(${Math.sin(t * 9) * 6 * (1 - seg(t, 0.4, 1.2)) + Math.sin(t * 3) * 2}deg)`;
        },
      };
    },
  };

  MG.register("pastel_pop", "Pastel pop", { pp_columns, pp_icon_badge });

  /* =================================================================
     CINEMATIC DOC, new effects (reference: the painting reveal reel)
     ================================================================= */
  const TYPE = "'Special Elite','Courier New',monospace" + HI;

  const cd_spotlight = {
    label: "Spotlight reveal",
    defaults: { x: 0.5, y: 0.36, radius: 430, lamp: true },
    mount(root, p) {
      const X = 1080 * p.x, Y = 1920 * p.y;
      const dark = el("div", "position:absolute;inset:0;", root);
      const cone = el("div", `position:absolute;left:${X - 360}px;top:0;width:720px;height:${Y}px;background:linear-gradient(180deg,rgba(255,226,170,.35),rgba(255,226,170,0));clip-path:polygon(44% 0,56% 0,100% 100%,0 100%);filter:blur(10px);mix-blend-mode:screen;`, root);
      const lamp = p.lamp ? el("div", `position:absolute;left:${X - 70}px;top:${Math.max(40, Y - p.radius - 80)}px;width:140px;height:26px;border-radius:13px;background:linear-gradient(#3a3027,#15110d);box-shadow:0 14px 40px rgba(255,220,160,.8);`, root) : null;
      return {
        update(t, dur) {
          const o = out(t, dur, 0.4);
          const flick = t < 0.5 ? (rand(Math.floor(t * 20)) > 0.45 ? 1 : 0.15) : 1;
          const r = p.radius * lerp(0.6, 1, ease.outCubic(seg(t, 0.4, 1.2)));
          const lit = flick * (1 - o);
          dark.style.background = `radial-gradient(${r}px ${r * 1.15}px at ${X}px ${Y}px,rgba(0,0,0,${0.05 + (1 - lit) * 0.8}) 0%,rgba(0,0,0,${0.55 + (1 - lit) * 0.4}) 60%,rgba(0,0,0,.9) 100%)`;
          dark.style.opacity = 1 - o;
          cone.style.opacity = lit * 0.9;
          if (lamp) lamp.style.opacity = 1 - o;
        },
      };
    },
  };

  const cd_paper_strips = {
    label: "Paper word strips",
    defaults: { text: "Could only have been painted by a madman", y: 0.16 },
    mount(root, p) {
      const box = el("div", `position:absolute;left:70px;right:70px;top:${1920 * p.y}px;display:flex;flex-wrap:wrap;gap:16px 12px;`, root);
      const ws = words(p.text).map((w, i) => el("span", `display:inline-block;padding:8px 18px 6px;background:#f6f2e8;color:#151515;font:400 58px/1 ${TYPE};box-shadow:2px 4px 8px rgba(0,0,0,.35);transform:rotate(${(rand(i + 3) - 0.5) * 5}deg);clip-path:polygon(0 4%,8% 0,30% 6%,55% 1%,80% 5%,100% 0,98% 96%,72% 100%,45% 95%,20% 100%,2% 96%);`, box, esc(w)));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3), step = Math.min(0.2, (dur * 0.6) / Math.max(ws.length, 1));
          ws.forEach((n, i) => { const v = t >= i * step; n.style.visibility = v ? "visible" : "hidden"; n.style.opacity = 1 - o; n.style.scale = v ? lerp(1.25, 1, ease.outCubic(seg(t, i * step, i * step + 0.12))) : 1; });
        },
      };
    },
  };

  MG.register("cinematic_doc", "Cinematic doc", { cd_spotlight, cd_paper_strips });

  /* =================================================================
     REALTOR HUD, new effect (reference: the listing edit)
     ================================================================= */
  const RH = "'Inter'" + HI, COND = "'Anton','Oswald'" + HI;

  const rh_big_word = {
    label: "Chrome headline",
    defaults: { top: "One Claude skill", word: "LISTING", sub: "edited this, not me", y: 0.12 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "text-align:center;");
      const top = el("div", `font:700 44px ${RH};color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.6);`, box, esc(p.top));
      const wrap = el("div", "position:relative;", box);
      const w = el("div", `font:400 210px/1 ${COND};letter-spacing:4px;background:linear-gradient(180deg,#ffffff 0%,#d9dde2 40%,#7d848c 55%,#eef1f4 75%,#a7adb4 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 8px 16px rgba(0,0,0,.6));`, wrap, esc(p.word));
      const sh = el("div", `position:absolute;inset:0;font:400 210px/1 ${COND};letter-spacing:4px;background:linear-gradient(100deg,transparent 40%,rgba(255,255,255,.9) 50%,transparent 60%);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;`, wrap, esc(p.word));
      const sub = el("div", `font:italic 400 52px 'Instrument Serif',serif;color:#fff;margin-top:6px;text-shadow:0 2px 12px rgba(0,0,0,.6);`, box, esc(p.sub));
        if (w.scrollWidth > 980) w.style.fontSize = sh.style.fontSize = Math.floor(210 * 980 / w.scrollWidth) + "px";
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3);
          fx(top, { op: ease.outCubic(seg(t, 0, 0.3)) * (1 - o) });
          const q = ease.outExpo(seg(t, 0.1, 0.6)); fx(wrap, { op: seg(t, 0.1, 0.2) * (1 - o), s: lerp(1.4, 1, q), blur: (1 - q) * 10 });
          sh.style.backgroundPosition = `${lerp(150, -50, seg(t, 0.6, 1.6))}% 0`;
          fx(sub, { op: ease.outCubic(seg(t, 0.5, 0.9)) * (1 - o), y: lerp(14, 0, seg(t, 0.5, 0.9)) });
        },
      };
    },
  };

  MG.register("realtor_hud", "Realtor HUD", { rh_big_word });

  /* =================================================================
     RETRO PRINT (reference: the tulip-mania retro piece)
     grainy paper, embossed bold titles, mustard / crimson cards, glowing bars
     ================================================================= */
  const RT = "'Archivo Black','Anton'" + HI;
  const MUSTARD = "#e3a11f", CRIMSON = "#a3141c", INK = "#2b1c0e";
  const emboss = "text-shadow:0 2px 0 rgba(255,255,255,.35),0 -2px 0 rgba(0,0,0,.35),0 10px 24px rgba(0,0,0,.55);";
  const deboss = "text-shadow:0 2px 0 rgba(255,255,255,.28),0 -1px 0 rgba(0,0,0,.45);";

  const rt_grain = {
    label: "Paper grain overlay",
    free: true,
    defaults: { amount: 0.28, warm: true },
    mount(root, p) {
      const tint = el("div", `position:absolute;inset:0;background:${p.warm ? "rgba(255,170,80,.14)" : "rgba(120,140,160,.12)"};mix-blend-mode:multiply;`, root);
      const vig = el("div", "position:absolute;inset:0;background:radial-gradient(90% 70% at 50% 50%,transparent 50%,rgba(20,10,0,.6));", root);
      const g = grain(root, p.amount, "overlay", 0.75);
      return {
        update(t, dur) {
          const q = seg(t, 0, 0.4) * (1 - seg(t, dur - 0.4, dur));
          tint.style.opacity = vig.style.opacity = q; g.svg.style.opacity = p.amount * q; g.tick(t);
        },
      };
    },
  };

  const rt_title = {
    label: "Embossed title",
    defaults: { text: "ONE FLOWER", color: "#f4efe6", y: 0.36 },
    mount(root, p) {
      const fs = Math.min(140, Math.floor(960 / (chars(p.text).length * 0.82)));
      const box = center(root, 540, 1920 * p.y, `white-space:nowrap;font:400 ${fs}px/1 ${RT};color:${p.color};letter-spacing:2px;${emboss}`);
      const ls = spans(box, chars(p.text));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3);
          ls.forEach((s, i) => { const q = ease.outCubic(seg(t, i * 0.04, i * 0.04 + 0.45)); fx(s, { op: q * (1 - o), y: lerp(50, 0, q) + Math.sin(t * 1.5 + i * 0.4) * 3, blur: (1 - q) * 8 }); });
        },
      };
    },
  };

  const rt_color_card = {
    label: "Letterpress colour card",
    defaults: { text: "CONFIDENCE COLLAPSED", bg: MUSTARD, ink: INK },
    mount(root, p) {
      const bg = el("div", `position:absolute;inset:0;background:radial-gradient(80% 60% at 50% 45%,${p.bg},color-mix(in srgb,${p.bg} 70%,#000));`, root);
      const g = grain(bg, 0.35, "overlay", 0.9);
      const lines = words(p.text);
      const fs = Math.min(150, Math.floor(960 / (Math.max(...lines.map(l => l.length)) * 0.72)));
      const box = center(bg, 540, 960, `text-align:center;font:400 ${fs}px/0.95 ${RT};color:${p.ink};${deboss}`);
      const ls = lines.map(l => el("div", "", box, esc(l)));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3);
          bg.style.opacity = ease.outCubic(seg(t, 0, 0.2)) * (1 - o); g.tick(t);
          bg.style.transform = `scale(${lerp(1.05, 1, ease.outCubic(seg(t, 0, dur)))})`;
          ls.forEach((n, i) => { const q = ease.outBack(seg(t, 0.15 + i * 0.12, 0.5 + i * 0.12)); fx(n, { op: clamp(q), s: lerp(1.3, 1, clamp(q)) }); });
        },
      };
    },
  };

  const rt_bars = {
    label: "Glowing bars",
    defaults: { values: [0.45, 0.8, 0.7, 0.95, 0.35], label: "", color: MUSTARD, background: true, crash: false },
    mount(root, p) {
      const bg = el("div", `position:absolute;inset:0;background:${p.background ? "radial-gradient(80% 60% at 50% 50%,#2a2622,#0d0b09)" : "transparent"};`, root);
      const g = p.background ? grain(bg, 0.3, "overlay", 0.9) : null;
      const vals = (p.values || []).slice(0, 8), n = vals.length, bw = 120, gap = 60, total = n * bw + (n - 1) * gap;
      const bars = vals.map((v, i) => el("div", `position:absolute;left:${540 - total / 2 + i * (bw + gap)}px;bottom:620px;width:${bw}px;height:${v * 900}px;background:linear-gradient(180deg,#fff0b8,${p.color} 35%,#b9770b);border-radius:6px;box-shadow:0 0 50px ${p.color}cc,0 0 120px ${p.color}66;transform-origin:bottom;`, bg));
      const lab = p.label ? el("div", `position:absolute;left:0;right:0;bottom:440px;text-align:center;font:400 84px ${RT};color:#f4efe6;${emboss}`, bg, esc(p.label)) : null;
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3); bg.style.opacity = ease.outCubic(seg(t, 0, 0.2)) * (1 - o); if (g) g.tick(t);
          const fall = p.crash ? ease.inCubic(seg(t, dur * 0.55, dur * 0.8)) : 0;
          bars.forEach((b, i) => { const q = ease.outCubic(seg(t, 0.1 + i * 0.08, 0.7 + i * 0.08)); b.style.transform = `scaleY(${q * (1 - fall * 0.85) + Math.sin(t * 6 + i) * 0.01})`; b.style.opacity = 0.75 + 0.25 * rand(Math.floor(t * 12) + i); });
          if (lab) fx(lab, { op: ease.outCubic(seg(t, 0.6, 1.0)) });
        },
      };
    },
  };

  const rt_stamp = {
    label: "Ink stamp",
    defaults: { text: "SOLD OUT", color: CRIMSON, x: 0.5, y: 0.62, angle: -10 },
    mount(root, p) {
      const f = roughFilter(root);
      const s = center(root, 1080 * p.x, 1920 * p.y, `padding:20px 46px;border:12px solid ${p.color};border-radius:16px;font:400 120px/1 ${RT};color:${p.color};white-space:nowrap;filter:${f};mix-blend-mode:multiply;opacity:.92;`);
      s.textContent = p.text;
      s.style.background = "#fff3da";
      s.style.mixBlendMode = "normal";
        if (s.scrollWidth > 980) s.style.fontSize = Math.floor(120 * 860 / s.scrollWidth) + "px";
      return {
        update(t, dur) {
          const o = out(t, dur, 0.25), q = ease.outExpo(seg(t, 0, 0.18)), hit = seg(t, 0.18, 0.4);
          s.style.opacity = 0.92 * seg(t, 0, 0.04) * (1 - o);
          s.style.transform = `translate(-50%,-50%) rotate(${p.angle}deg) scale(${lerp(2.4, 1, q)}) translate(${hit > 0 && hit < 1 ? Math.sin(t * 80) * 6 * (1 - hit) : 0}px,0)`;
        },
      };
    },
  };

  MG.register("retro_print", "Retro print", { rt_grain, rt_title, rt_color_card, rt_bars, rt_stamp });

  /* =================================================================
     MONO EDITORIAL (reference: the "voice / currency / empire" reel)
     light grey paper, window shadows, black-and-white photos, small serif
     lines, newspaper page
     ================================================================= */
  const MSERIF = "'Cormorant Garamond','Playfair Display',serif" + HI, MSANS = "'Inter'" + HI;
  const PAPER = "#e8e7e3";

  const mn_paper_bg = {
    label: "Grey paper backdrop",
    free: true,
    defaults: { tone: PAPER, shadows: true },
    mount(root, p) {
      const bg = el("div", `position:absolute;inset:0;background:radial-gradient(90% 70% at 40% 30%,#f6f5f2,${p.tone} 55%,#cfcdc8);overflow:hidden;`, root);
      const sh = p.shadows ? el("div", "position:absolute;inset:-20%;background:repeating-linear-gradient(118deg,rgba(0,0,0,0) 0 150px,rgba(0,0,0,.09) 150px 210px,rgba(0,0,0,0) 210px 330px);filter:blur(22px);", bg) : null;
      const g = grain(bg, 0.12, "multiply", 0.9);
      return {
        update(t, dur) {
          bg.style.opacity = ease.outCubic(seg(t, 0, 0.4)) * (1 - seg(t, dur - 0.4, dur)); g.tick(t);
          if (sh) sh.style.transform = `translateX(${Math.sin(t * 0.3) * 30}px)`;
        },
      };
    },
  };

  const mn_typed_line = {
    label: "Serif typed line",
    caption: true,
    defaults: { text: "He never raised his", emphasis: "voice", ink: "#1a1a1a", y: 0.16 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, `width:900px;text-align:center;color:${p.ink};`);
      const all = [...words(p.text).map(w => ({ w, em: false })), ...words(p.emphasis).map(w => ({ w, em: true }))];
      const ws = all.map(o => el("span", o.em
        ? `display:inline-block;margin:0 .14em;font:italic 600 76px/1.2 ${MSERIF};border-bottom:3px solid ${p.ink};`
        : `display:inline-block;margin:0 .12em;font:500 56px/1.2 ${MSERIF};`, box, esc(o.w)));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3), step = Math.min(0.22, dur * 0.55 / Math.max(ws.length, 1));
          ws.forEach((n, i) => { const q = ease.outCubic(seg(t, i * step, i * step + 0.25)); fx(n, { op: q * (1 - o), y: lerp(12, 0, q), blur: (1 - q) * 6 }); });
        },
      };
    },
  };

  const mn_photo_frame = {
    label: "B&W photo frame",
    defaults: { image: "", caption: "They called him", x: 0.5, y: 0.46, w: 560, h: 700, angle: -2 },
    mount(root, p) {
      const X = 1080 * p.x, Y = 1920 * p.y;
      const f = el("div", `position:absolute;left:${X - p.w / 2}px;top:${Y - p.h / 2}px;width:${p.w}px;height:${p.h}px;padding:18px;background:#fbfbf9;box-shadow:0 30px 60px rgba(0,0,0,.35),0 6px 14px rgba(0,0,0,.2);`, root);
      const inner = el("div", "width:100%;height:100%;overflow:hidden;background:linear-gradient(160deg,#8d8d8d,#2e2e2e);display:grid;place-items:center;", f);
      if (p.image) { const im = el("img", "width:100%;height:100%;object-fit:cover;filter:grayscale(1) contrast(1.15);", inner); im.src = p.image; }
      else el("div", "", inner, `<svg viewBox="0 0 100 120" width="${p.w * 0.6}"><circle cx="50" cy="38" r="20" fill="#1c1c1c"/><path d="M12 120 Q14 70 50 66 Q86 70 88 120Z" fill="#1c1c1c"/></svg>`);
      const cap = el("div", `position:absolute;left:0;right:0;top:${Y + p.h / 2 + 50}px;text-align:center;font:500 56px ${MSERIF};color:#1a1a1a;`, root, esc(p.caption));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.35), q = ease.outBack(seg(t, 0, 0.55));
          f.style.opacity = seg(t, 0, 0.1) * (1 - o);
          f.style.transform = `translateY(${lerp(120, 0, clamp(q)) - o * 60}px) rotate(${lerp(p.angle - 6, p.angle, clamp(q))}deg) scale(${lerp(0.9, 1, clamp(q)) + t * 0.006})`;
          fx(cap, { op: ease.outCubic(seg(t, 0.5, 0.9)) * (1 - o) });
        },
      };
    },
  };

  const mn_newspaper = {
    label: "Newspaper page",
    defaults: { masthead: "THE DAILY TIMES", headline: "BREAKING NEWS", title: "The man nobody could refuse", image: "" },
    mount(root, p) {
      const pg = el("div", `position:absolute;left:150px;top:470px;width:780px;height:1000px;padding:40px 44px;background:#f4f2ec;color:#111;box-shadow:0 40px 80px rgba(0,0,0,.35);font-family:${MSERIF};`, root);
      el("div", `text-align:center;font:700 40px ${MSERIF};letter-spacing:4px;border-bottom:3px double #111;padding-bottom:10px;`, pg, esc(p.masthead));
      el("div", `font:900 96px/1 'Playfair Display',serif;letter-spacing:-1px;margin:18px 0 6px;`, pg, esc(p.headline));
      el("div", `font:italic 500 44px/1.1 ${MSERIF};margin-bottom:22px;`, pg, esc(p.title));
      const row = el("div", "display:flex;gap:24px;", pg);
      const ph = el("div", "flex:0 0 400px;height:470px;background:linear-gradient(160deg,#9a9a9a,#333);overflow:hidden;", row);
      if (p.image) { const im = el("img", "width:100%;height:100%;object-fit:cover;filter:grayscale(1) contrast(1.2);", ph); im.src = p.image; }
      const txt = el("div", "flex:1;display:flex;flex-direction:column;gap:14px;padding-top:6px;", row);
      for (let i = 0; i < 16; i++) el("div", `height:12px;width:${70 + rand(i) * 30}%;background:#bdbab2;border-radius:2px;`, txt);
      for (let i = 0; i < 5; i++) el("div", `height:12px;width:${60 + rand(i + 40) * 40}%;background:#cfccc4;border-radius:2px;margin-top:${i ? 14 : 30}px;`, pg);
      return {
        update(t, dur) {
          const o = out(t, dur, 0.35), q = ease.outCubic(seg(t, 0, 0.7));
          pg.style.opacity = seg(t, 0, 0.1) * (1 - o);
          pg.style.transform = `translateY(${lerp(900, 0, q) - o * 100}px) rotate(${lerp(14, -3, q)}deg) scale(${lerp(1.2, 1, q) + t * 0.006})`;
        },
      };
    },
  };

  const mn_icon_3d = {
    label: "Monochrome icon",
    defaults: { icon: "scale", word: "Loyalty was", y: 0.40 },
    mount(root, p) {
      const Y = 1920 * p.y;
      const word = el("div", `position:absolute;left:0;right:0;top:${Y - 330}px;text-align:center;font:500 60px ${MSERIF};color:#1a1a1a;`, root, esc(p.word));
      const ic = el("div", `position:absolute;left:${540 - 210}px;top:${Y - 210}px;width:420px;height:420px;display:grid;place-items:center;filter:drop-shadow(0 30px 26px rgba(0,0,0,.35)) drop-shadow(0 2px 0 #fff);`, root,
        icon(p.icon, 380, "#2b2b2b", 1.6).replace("<svg", '<svg style="filter:drop-shadow(-3px -3px 0 #8a8a8a)"'));
      const shadow = el("div", `position:absolute;left:${540 - 180}px;top:${Y + 210}px;width:360px;height:40px;border-radius:50%;background:radial-gradient(rgba(0,0,0,.35),transparent 70%);`, root);
      return {
        update(t, dur) {
          const o = out(t, dur, 0.35), q = ease.outBack(seg(t, 0.15, 0.7));
          fx(word, { op: ease.outCubic(seg(t, 0, 0.4)) * (1 - o) });
          fx(ic, { op: clamp(seg(t, 0.15, 0.3)) * (1 - o), y: lerp(-200, 0, clamp(q)) + Math.sin(t * 1.6) * 8, s: lerp(0.8, 1, clamp(q)), r: Math.sin(t * 1.2) * 3 });
          shadow.style.opacity = clamp(q) * (1 - o) * (0.8 - Math.sin(t * 1.6) * 0.1);
        },
      };
    },
  };

  MG.register("mono_editorial", "Mono editorial", { mn_paper_bg, mn_typed_line, mn_photo_frame, mn_newspaper, mn_icon_3d });
})();
