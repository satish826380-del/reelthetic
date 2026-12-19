/*
  Premium style packs A (load after templates.js):
  red_podcast, saas_ui, electric_blue, echo_type, pastel_pop
*/
(function () {
  "use strict";
  const U = MG.util, { el, esc, icon, fx, spans, words, chars, center, outlineRect, rand, HI } = U;
  const { ease, seg, clamp, lerp } = MG;
  const io = (t, dur, a = 0.3, b = 0.25) => Math.min(ease.outCubic(seg(t, 0, a)), 1 - ease.inCubic(seg(t, dur - b, dur)));
  const out = (t, dur, b = 0.25) => ease.inCubic(seg(t, dur - b, dur));
  const NS = "http://www.w3.org/2000/svg";
  const svgPath = (parent, d, css, color, width) => {
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 1080 1920"); s.setAttribute("width", "1080"); s.setAttribute("height", "1920");
    s.style.cssText = "position:absolute;left:0;top:0;overflow:visible;" + (css || "");
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d); p.setAttribute("fill", "none"); p.setAttribute("stroke", color); p.setAttribute("stroke-width", width);
    p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round");
    s.appendChild(p); parent.appendChild(s);
    const len = p.getTotalLength ? p.getTotalLength() || 3000 : 3000;
    p.setAttribute("stroke-dasharray", len); p.setAttribute("stroke-dashoffset", len);
    return { svg: s, path: p, draw: q => p.setAttribute("stroke-dashoffset", len * (1 - clamp(q))) };
  };

  /* =================================================================
     RED PODCAST: black and red, condensed caps, boxed words, red bars
     ================================================================= */
  const RP = "'Anton','Oswald'" + HI, RPS = "'Oswald'" + HI, RED = "#e10600";

  const rp_word_row = {
    label: "Word boxes + keyword",
    defaults: { words: ["EVEN", "IF", "IN", "THE"], keyword: "BEGINNING", sub: "you have to say", y: 0.66 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "width:1000px;text-align:center;");
      const row = el("div", "display:flex;justify-content:center;gap:16px;margin-bottom:18px;", box);
      const ws = (p.words || []).slice(0, 6).map(w => el("div", `border:3px solid #fff;padding:6px 18px;font:500 50px/1 ${RPS};color:#fff;text-transform:uppercase;`, row, esc(w)));
      const kwWrap = el("div", "position:relative;display:inline-block;", box);
      const bar = el("div", `position:absolute;left:-20px;right:-20px;bottom:8px;height:58px;background:${RED};transform-origin:left;`, kwWrap);
      const kw = el("div", `position:relative;font:400 168px/1 ${RP};color:#fff;text-transform:uppercase;letter-spacing:2px;`, kwWrap, esc(p.keyword));
      const sub = el("div", `font:400 44px ${RPS};color:#fff;text-transform:uppercase;letter-spacing:6px;margin-top:20px;`, box, esc(p.sub));
      return {
        update(t, dur) {
          const o = 1 - out(t, dur);
          ws.forEach((w, i) => { const q = ease.outBack(seg(t, i * 0.09, i * 0.09 + 0.25)); fx(w, { op: seg(t, i * 0.09, i * 0.09 + 0.05) * o, s: lerp(0.5, 1, clamp(q)) }); });
          const k0 = 0.1 + ws.length * 0.09, qk = ease.outExpo(seg(t, k0, k0 + 0.35));
          fx(kw, { op: seg(t, k0, k0 + 0.08) * o, s: lerp(1.5, 1, qk), blur: (1 - qk) * 10 });
          bar.style.transform = `scaleX(${ease.inOutCubic(seg(t, k0 + 0.2, k0 + 0.5)) * o})`;
          fx(sub, { op: ease.outCubic(seg(t, k0 + 0.4, k0 + 0.7)) * o, y: lerp(14, 0, seg(t, k0 + 0.4, k0 + 0.7)) });
        },
      };
    },
  };

  const rp_frame_title = {
    label: "Framed title",
    defaults: { top: "WRITE", small: "the", main: "STORY", bottom: "down", y: 0.30 },
    mount(root, p) {
      const W = 620, H = 470, x0 = 540 - W / 2, y0 = 1920 * p.y - H / 2;
      const frame = outlineRect(root, x0, y0, W, H, "#fff", 6);
      const box = el("div", `position:absolute;left:${x0}px;top:${y0}px;width:${W}px;height:${H}px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-transform:uppercase;`, root);
      const a = el("div", `font:400 130px/0.95 ${RP};`, box, esc(p.top));
      const s = el("div", `font:italic 400 52px/1 'Instrument Serif',serif;text-transform:none;margin:4px 0;`, box, esc(p.small));
      const m = el("div", `font:400 150px/0.95 ${RP};color:${RED};`, box, esc(p.main));
      const b = el("div", `font:400 56px/1.1 ${RPS};letter-spacing:4px;text-transform:lowercase;`, box, esc(p.bottom));
      return {
        update(t, dur) {
          const o = 1 - out(t, dur);
          frame.draw(ease.inOutCubic(seg(t, 0, 0.6)) * o); frame.svg.style.opacity = o;
          [a, s, m, b].forEach((n, i) => { const q = ease.outCubic(seg(t, 0.15 + i * 0.12, 0.45 + i * 0.12)); fx(n, { op: q * o, y: lerp(30, 0, q), blur: (1 - q) * 8 }); });
        },
      };
    },
  };

  const rp_bars = {
    label: "Red bar subtitles",
    caption: true,
    defaults: { text: "this would be believed", y: 0.80 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "width:960px;display:flex;flex-wrap:wrap;justify-content:center;gap:12px 10px;");
      const ws = words(p.text).map(w => el("span", `background:${RED};color:#fff;padding:6px 18px 4px;font:500 60px/1.1 ${RPS};text-transform:uppercase;`, box, esc(w)));
      return {
        update(t, dur) {
          const o = 1 - out(t, dur, 0.15), step = Math.min(0.18, (dur * 0.6) / Math.max(ws.length, 1));
          ws.forEach((w, i) => { const q = ease.outBack(seg(t, i * step, i * step + 0.2)); fx(w, { op: seg(t, i * step, i * step + 0.04) * o, y: lerp(30, 0, clamp(q)), s: lerp(0.85, 1, clamp(q)) }); });
        },
      };
    },
  };

  const rp_split = {
    label: "Lead + giant word",
    defaults: { lead: "How can someone", keyword: "BUILD", y: 0.40 },
    mount(root, p) {
      const Y = 1920 * p.y;
      const slash = el("div", `position:absolute;left:380px;top:${Y - 130}px;width:760px;height:260px;background:${RED};transform-origin:left center;clip-path:polygon(12% 0,100% 0,100% 100%,0 100%);`, root);
      const lead = el("div", `position:absolute;left:70px;top:${Y - 120}px;width:330px;font:400 62px/1.08 ${RPS};color:#fff;`, root);
      const ls = words(p.lead).map(w => el("div", "", lead, esc(w)));
      if (lead.scrollWidth > 330) lead.style.fontSize = 62 * 295 / lead.scrollWidth + "px";
      const kw = el("div", `position:absolute;left:400px;right:30px;top:${Y - 120}px;font:400 220px/1 ${RP};color:#fff;text-transform:uppercase;text-align:center;white-space:nowrap;`, root, esc(p.keyword));
      if (kw.scrollWidth > 640) {
        kw.style.fontSize = Math.floor(220 * 640 / kw.scrollWidth) + "px";
        kw.style.lineHeight = "240px";
      }
      return {
        update(t, dur) {
          const o = 1 - out(t, dur);
          ls.forEach((n, i) => { const q = ease.outCubic(seg(t, i * 0.08, i * 0.08 + 0.3)); fx(n, { op: q * o, x: lerp(-40, 0, q) }); });
          slash.style.transform = `scaleX(${ease.outExpo(seg(t, 0.25, 0.6)) * o})`;
          const q = ease.outBack(seg(t, 0.35, 0.65)); fx(kw, { op: seg(t, 0.35, 0.4) * o, s: lerp(1.6, 1, clamp(q)) });
        },
      };
    },
  };

  const rp_counter = {
    label: "Red counter",
    defaults: { value: 100, prefix: "", suffix: "K", label: "VIEWS IN 24 HOURS", y: 0.62 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "text-align:center;width:1000px;");
      const n = el("div", `font:400 260px/1 ${RP};color:#fff;font-variant-numeric:tabular-nums;`, box);
      const ticks = el("div", "display:flex;justify-content:center;gap:10px;margin:10px 0 18px;", box);
      const tk = Array.from({ length: 20 }, () => el("div", `width:14px;height:36px;background:${RED};transform-origin:bottom;`, ticks));
      const lab = el("div", `font:500 52px ${RPS};color:#fff;letter-spacing:6px;`, box, esc(p.label));
      return {
        update(t, dur) {
          const o = 1 - out(t, dur), q = ease.outCubic(seg(t, 0.05, Math.min(1.3, dur * 0.6)));
          n.textContent = p.prefix + Math.round(Number(p.value) * q).toLocaleString("en-IN") + p.suffix;
          fx(n, { op: seg(t, 0, 0.1) * o, s: lerp(0.8, 1, q) });
          tk.forEach((k, i) => { k.style.transform = `scaleY(${clamp(q * 20 - i) * o})`; });
          fx(lab, { op: ease.outCubic(seg(t, 0.4, 0.7)) * o });
        },
      };
    },
  };

  MG.register("red_podcast", "Red podcast", { rp_word_row, rp_frame_title, rp_bars, rp_split, rp_counter });

  /* =================================================================
     SAAS UI: lime green, white product cards, notifications, charts
     ================================================================= */
  const UI = "'Inter',system-ui" + HI, LIME = "#b4ff1f";
  const card = "background:#fff;border-radius:40px;box-shadow:0 30px 70px rgba(0,0,0,.28),0 0 0 1px rgba(0,0,0,.04);color:#111;";

  const ui_notification = {
    label: "Notification",
    defaults: { app: "Payments", title: "Payment received", body: "₹24,000 from a new client", y: 0.10 },
    mount(root, p) {
      const n = el("div", `position:absolute;left:60px;right:60px;top:${1920 * p.y}px;padding:34px 38px;display:flex;gap:28px;align-items:center;${card}background:rgba(255,255,255,.92);backdrop-filter:blur(20px);`, root);
      el("div", `flex:none;width:110px;height:110px;border-radius:28px;background:${LIME};display:grid;place-items:center;`, n, icon("money", 64, "#111", 2.2));
      const tx = el("div", "flex:1;", n);
      el("div", `display:flex;justify-content:space-between;font:600 32px ${UI};color:#777;`, tx, `<span>${esc(p.app)}</span><span>now</span>`);
      el("div", `font:700 46px/1.2 ${UI};margin-top:4px;`, tx, esc(p.title));
      el("div", `font:400 40px/1.3 ${UI};color:#333;`, tx, esc(p.body));
      return {
        update(t, dur) {
          const q = ease.outBack(seg(t, 0, 0.45)), o = ease.inCubic(seg(t, dur - 0.35, dur));
          fx(n, { op: seg(t, 0, 0.1), y: lerp(-420, 0, clamp(q)) - o * 420, s: lerp(0.92, 1, clamp(q)) });
        },
      };
    },
  };

  const ui_money_card = {
    label: "Revenue card",
    defaults: { amount: 248000, prefix: "₹", label: "Revenue this month", change: "+38%", y: 0.64 },
    mount(root, p) {
      const c = el("div", `position:absolute;left:110px;right:110px;top:${1920 * p.y - 230}px;height:460px;padding:44px 50px;${card}overflow:hidden;`, root);
      el("div", `display:flex;justify-content:space-between;align-items:center;font:500 38px ${UI};color:#666;`, c, `<span>${esc(p.label)}</span><span style="background:${LIME};color:#111;font-weight:700;padding:6px 18px;border-radius:999px">${esc(p.change)}</span>`);
      const num = el("div", `font:800 120px/1.1 ${UI};letter-spacing:-3px;margin-top:10px;font-variant-numeric:tabular-nums;`, c);
      const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 760 170"); s.setAttribute("width", "100%"); s.setAttribute("height", "170"); c.appendChild(s);
      const pts = [0, 30, 22, 55, 40, 48, 70, 62, 95, 120, 110, 150].map((v, i, a) => `${(i / (a.length - 1)) * 760},${165 - v}`).join(" ");
      const area = document.createElementNS(NS, "polygon"); area.setAttribute("points", `0,170 ${pts} 760,170`); area.setAttribute("fill", "rgba(180,255,31,.35)"); s.appendChild(area);
      const line = document.createElementNS(NS, "polyline"); line.setAttribute("points", pts); line.setAttribute("fill", "none"); line.setAttribute("stroke", "#5fbf00"); line.setAttribute("stroke-width", "8"); line.setAttribute("stroke-linejoin", "round"); s.appendChild(line);
      line.setAttribute("stroke-dasharray", "1200"); line.setAttribute("stroke-dashoffset", "1200");
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3), q = ease.outBack(seg(t, 0, 0.45)), qc = ease.outCubic(seg(t, 0.25, Math.min(1.5, dur * 0.65)));
          fx(c, { op: seg(t, 0, 0.1) * (1 - o), y: lerp(200, 0, clamp(q)), s: lerp(0.9, 1, clamp(q)) - o * 0.1 });
          num.textContent = p.prefix + Math.round(Number(p.amount) * qc).toLocaleString("en-IN");
          line.setAttribute("stroke-dashoffset", 1200 * (1 - qc)); area.style.opacity = qc;
        },
      };
    },
  };

  const ui_progress = {
    label: "Progress card",
    defaults: { label: "Exporting your edit", value: 100, y: 0.72 },
    mount(root, p) {
      const c = el("div", `position:absolute;left:110px;right:110px;top:${1920 * p.y - 120}px;padding:40px 46px;${card}`, root);
      const top = el("div", `display:flex;justify-content:space-between;font:600 42px ${UI};`, c);
      el("span", "", top, esc(p.label)); const pct = el("span", "font-variant-numeric:tabular-nums;", top);
      const tr = el("div", "height:30px;border-radius:15px;background:#eee;margin-top:26px;overflow:hidden;", c);
      const bar = el("div", `height:100%;width:100%;background:linear-gradient(90deg,#7bd300,${LIME});border-radius:15px;transform-origin:left;`, tr);
      const done = el("div", `position:absolute;right:-30px;top:-30px;width:96px;height:96px;border-radius:50%;background:${LIME};display:grid;place-items:center;box-shadow:0 10px 24px rgba(0,0,0,.25);`, c, icon("check", 56, "#111", 3));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3), q = ease.outBack(seg(t, 0, 0.4)), v = ease.inOutCubic(seg(t, 0.3, Math.max(0.8, dur - 0.8)));
          fx(c, { op: seg(t, 0, 0.1) * (1 - o), y: lerp(160, 0, clamp(q)) });
          bar.style.transform = `scaleX(${v * Number(p.value) / 100})`;
          pct.textContent = Math.round(v * Number(p.value)) + "%";
          fx(done, { s: Math.max(0, ease.outBack(seg(t, dur - 0.75, dur - 0.5))) });
        },
      };
    },
  };

  const ui_pills = {
    label: "Stat pills",
    defaults: { items: ["+312% views", "2.1M reach", "48h delivery"], y: 0.84 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "width:1000px;display:flex;flex-wrap:wrap;justify-content:center;gap:20px;");
      const ps = (p.items || []).slice(0, 4).map(s => el("div", `display:flex;align-items:center;gap:16px;padding:20px 32px;border-radius:999px;background:rgba(17,17,17,.82);backdrop-filter:blur(10px);color:#fff;font:700 44px ${UI};border:2px solid rgba(180,255,31,.6);`, box,
        `<span style="width:22px;height:22px;border-radius:50%;background:${LIME};box-shadow:0 0 18px ${LIME}"></span>${esc(s)}`));
      return {
        update(t, dur) {
          const o = out(t, dur);
          ps.forEach((n, i) => { const q = ease.outBack(seg(t, i * 0.12, i * 0.12 + 0.35)); fx(n, { op: seg(t, i * 0.12, i * 0.12 + 0.06) * (1 - o), y: lerp(50, 0, clamp(q)), s: Math.max(0, q) * (1 - o * 0.3) }); });
        },
      };
    },
  };

  const ui_tag_title = {
    label: "Tag + title",
    defaults: { tag: "Final Edit", title: "POV: You hired me to edit your VSL", y: 0.07 },
    mount(root, p) {
      const box = el("div", `position:absolute;left:80px;right:80px;top:${1920 * p.y}px;text-align:center;`, root);
      const tag = el("div", `display:inline-block;padding:12px 30px;border-radius:999px;background:${LIME};color:#111;font:700 36px ${UI};margin-bottom:22px;`, box, esc(p.tag));
      const ti = el("div", `font:700 64px/1.15 ${UI};color:#fff;text-shadow:0 4px 24px rgba(0,0,0,.5);text-wrap:balance;letter-spacing:-1px;`, box, esc(p.title));
      return {
        update(t, dur) {
          const o = out(t, dur);
          fx(tag, { op: (1 - o), s: Math.max(0, ease.outBack(seg(t, 0, 0.35))) });
          const q = ease.outCubic(seg(t, 0.2, 0.6)); fx(ti, { op: q * (1 - o), y: lerp(24, 0, q), blur: (1 - q) * 8 });
        },
      };
    },
  };

  MG.register("saas_ui", "SaaS UI", { ui_notification, ui_money_card, ui_progress, ui_pills, ui_tag_title });

  /* =================================================================
     ELECTRIC BLUE: blue gradient keywords, HUD ring, blue flashes
     ================================================================= */
  const EB = "'Montserrat'" + HI, EBS = "'Inter'" + HI;
  const BLUE = "linear-gradient(180deg,#e4f6ff 0%,#7fcbff 40%,#2d6cff 100%)";

  const eb_keyword = {
    label: "Blue keyword",
    defaults: { lead: "that's how you turn viewers into", keyword: "Prospects", y: 0.62 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "width:1000px;text-align:center;");
      const lead = el("div", `font:500 42px ${EBS};color:#fff;text-shadow:0 2px 14px rgba(0,0,0,.5);margin-bottom:4px;`, box, esc(p.lead));
      const kw = el("div", `font:800 150px/1.05 ${EB};letter-spacing:-3px;white-space:nowrap;filter:drop-shadow(0 0 28px rgba(60,140,255,.75));`, box);
      const ls = spans(kw, chars(p.keyword), `background:${BLUE};-webkit-background-clip:text;background-clip:text;color:transparent;`);
      if (kw.scrollWidth > 980) kw.style.fontSize = Math.floor(150 * 980 / kw.scrollWidth) + "px";
      return {
        update(t, dur) {
          const o = out(t, dur);
          const q0 = ease.outCubic(seg(t, 0, 0.3)); fx(lead, { op: q0 * (1 - o), y: lerp(16, 0, q0) });
          ls.forEach((s, i) => { const q = ease.outCubic(seg(t, 0.15 + i * 0.035, 0.5 + i * 0.035)); fx(s, { op: q * (1 - o), y: lerp(70, 0, q), blur: (1 - q) * 14 + o * 12 }); });
        },
      };
    },
  };

  const eb_ring = {
    label: "HUD ring",
    defaults: { x: 0.5, y: 0.33, r: 270, label: "Focus here" },
    mount(root, p) {
      const X = 1080 * p.x, Y = 1920 * p.y, R = p.r;
      const ring = svgPath(root, `M ${X} ${Y - R} A ${R} ${R} 0 1 1 ${X - 0.1} ${Y - R}`, "filter:drop-shadow(0 0 12px rgba(80,160,255,.9))", "#bfe6ff", 5);
      const ticks = el("div", `position:absolute;left:${X - R - 30}px;top:${Y - R - 30}px;width:${2 * R + 60}px;height:${2 * R + 60}px;border-radius:50%;
        background:repeating-conic-gradient(from 0deg,rgba(150,210,255,.9) 0 1.2deg,transparent 1.2deg 10deg);-webkit-mask:radial-gradient(circle,transparent ${R + 14}px,#000 ${R + 15}px,#000 ${R + 28}px,transparent ${R + 29}px);mask:radial-gradient(circle,transparent ${R + 14}px,#000 ${R + 15}px,#000 ${R + 28}px,transparent ${R + 29}px);`, root);
      const lab = el("div", `position:absolute;left:${X + R * 0.6}px;top:${Y + R * 0.75}px;padding:12px 26px;border-radius:999px;background:rgba(30,90,255,.85);color:#fff;font:700 36px ${EBS};white-space:nowrap;box-shadow:0 0 24px rgba(60,140,255,.8);`, root, esc(p.label));
      return {
        update(t, dur) {
          const o = out(t, dur);
          ring.draw(ease.inOutCubic(seg(t, 0, 0.6))); ring.svg.style.opacity = 1 - o;
          ticks.style.opacity = seg(t, 0.3, 0.6) * (1 - o); ticks.style.transform = `rotate(${t * 25}deg)`;
          fx(lab, { op: (1 - o), s: Math.max(0, ease.outBack(seg(t, 0.5, 0.8))) });
        },
      };
    },
  };

  const eb_flash = {
    label: "Blue flash",
    free: true,
    defaults: { strength: 0.85 },
    mount(root, p) {
      const w = el("div", "position:absolute;inset:0;background:radial-gradient(70% 55% at 50% 45%,rgba(190,230,255,.95),rgba(40,110,255,.75) 55%,rgba(10,30,120,.85));mix-blend-mode:screen;", root);
      const streak = el("div", "position:absolute;left:-30%;right:-30%;top:46%;height:16px;background:linear-gradient(90deg,transparent,#fff,transparent);filter:blur(4px);", root);
      return {
        update(t, dur) {
          const mid = dur / 2, q = 1 - Math.abs(t - mid) / mid;
          w.style.opacity = Math.pow(clamp(q), 1.6) * p.strength;
          fx(streak, { op: clamp(q * 1.4), s: lerp(0.3, 1.2, q) });
        },
      };
    },
  };

  const eb_glass_icon = {
    label: "Glass icon",
    defaults: { icon: "brain", label: "Your brain on camera", x: 0.24, y: 0.80 },
    mount(root, p) {
      const X = 1080 * p.x, Y = 1920 * p.y;
      const b = el("div", `position:absolute;left:${X - 110}px;top:${Y - 110}px;width:220px;height:220px;border-radius:56px;display:grid;place-items:center;
        background:linear-gradient(145deg,rgba(255,255,255,.55),rgba(120,180,255,.18));border:3px solid rgba(255,255,255,.7);backdrop-filter:blur(18px);box-shadow:0 20px 50px rgba(20,60,200,.45),inset 0 2px 0 rgba(255,255,255,.8);`, root,
        icon(p.icon, 130, "#2a63ff", 2));
      const lab = el("div", `position:absolute;left:${X + 140}px;top:${Y - 40}px;max-width:${1000 - X - 140}px;font:700 46px/1.15 ${EBS};color:#fff;text-shadow:0 2px 16px rgba(0,0,0,.55);`, root, esc(p.label));
      return {
        update(t, dur) {
          const o = out(t, dur), q = ease.outBack(seg(t, 0, 0.4));
          fx(b, { op: seg(t, 0, 0.08) * (1 - o), s: Math.max(0, q) * (1 - o * 0.5), r: lerp(-20, 0, clamp(q)) + Math.sin(t * 2) * 3, y: Math.sin(t * 2.2) * 10 });
          const ql = ease.outCubic(seg(t, 0.25, 0.6)); fx(lab, { op: ql * (1 - o), x: lerp(-30, 0, ql) });
        },
      };
    },
  };

  const eb_scan = {
    label: "Scan reveal",
    defaults: { text: "Camera stresses you out", y: 0.56 },
    mount(root, p) {
      const Y = 1920 * p.y;
      const txt = el("div", `position:absolute;left:60px;right:60px;top:${Y - 70}px;text-align:center;font:800 96px/1.1 ${EB};color:#fff;letter-spacing:-2px;text-shadow:0 0 30px rgba(60,140,255,.8);text-wrap:balance;`, root, esc(p.text));
      const line = el("div", `position:absolute;left:0;right:0;height:8px;background:#bfe6ff;box-shadow:0 0 30px 8px rgba(80,160,255,.9);`, root);
      return {
        update(t, dur) {
          const q = ease.inOutCubic(seg(t, 0, 0.7)), h = txt.offsetHeight || 220, top = Y - 70;
          const ly = top - 30 + q * (h + 60);
          line.style.top = ly + "px"; line.style.opacity = q > 0 && q < 1 ? 1 : 0;
          txt.style.clipPath = `inset(0 0 ${Math.max(0, 100 - ((ly - top) / h) * 100)}% 0)`;
          txt.style.opacity = 1 - out(t, dur);
        },
      };
    },
  };

  MG.register("electric_blue", "Electric blue", { eb_keyword, eb_ring, eb_flash, eb_glass_icon, eb_scan });

  /* =================================================================
     ECHO TYPE: kinetic typography, outline echoes, scrambles, masks
     ================================================================= */
  const ET = "'Anton','Archivo Black'" + HI;

  const et_echo = {
    label: "Echo stack",
    defaults: { word: "UNDERSTOOD", color: "#ffffff", y: 0.42 },
    mount(root, p) {
      const Y = 1920 * p.y, fs = Math.min(200, Math.floor(980 / (chars(p.word).length * 0.52)));
      const copies = [-2, -1, 1, 2, 0].map(k => {
        const n = el("div", `position:absolute;left:0;right:0;top:${Y - fs / 2}px;text-align:center;font:400 ${fs}px/1 ${ET};text-transform:uppercase;white-space:nowrap;letter-spacing:2px;` +
          (k === 0 ? `color:${p.color};text-shadow:0 6px 30px rgba(0,0,0,.4);` : `color:transparent;-webkit-text-stroke:3px ${p.color};`), root, esc(p.word));
        return { n, k };
      });
      return {
        update(t, dur) {
          const o = out(t, dur), q = ease.outExpo(seg(t, 0.15, 0.8));
          copies.forEach(({ n, k }) => {
            if (k === 0) return fx(n, { op: seg(t, 0, 0.1) * (1 - o), s: lerp(1.3, 1, ease.outCubic(seg(t, 0, 0.3))) });
            fx(n, { op: (1 - Math.abs(k) * 0.34) * seg(t, 0.26, 0.46) * (1 - o), y: k * fs * 1.16 * q });
          });
        },
      };
    },
  };

  const et_split = {
    label: "Split halves",
    defaults: { word: "FOCUS", color: "#ffffff", y: 0.50 },
    mount(root, p) {
      const Y = 1920 * p.y, fs = Math.min(320, Math.floor(1000 / (chars(p.word).length * 0.55)));
      const mk = clip => el("div", `position:absolute;left:0;right:0;top:${Y - fs / 2}px;text-align:center;font:400 ${fs}px/1 ${ET};color:${p.color};text-transform:uppercase;white-space:nowrap;clip-path:${clip};`, root, esc(p.word));
      const top = mk("inset(0 0 50% 0)"), bot = mk("inset(50% 0 0 0)");
      const line = el("div", `position:absolute;left:80px;right:80px;top:${Y}px;height:4px;background:${p.color};transform-origin:center;`, root);
      return {
        update(t, dur) {
          const o = out(t, dur), q = ease.outExpo(seg(t, 0.1, 0.6)), sep = ease.inCubic(seg(t, dur - 0.3, dur)) * 120;
          fx(top, { op: seg(t, 0.1, 0.15), x: lerp(-1100, 0, q), y: -sep }); fx(bot, { op: seg(t, 0.1, 0.15), x: lerp(1100, 0, q), y: sep });
          top.style.opacity = bot.style.opacity = 1 - o;
          line.style.transform = `scaleX(${ease.outCubic(seg(t, 0, 0.3)) * (1 - ease.outCubic(seg(t, 0.5, 0.8)))})`;
        },
      };
    },
  };

  const et_frame_lines = {
    label: "Top + bottom lines",
    defaults: { top: "AND THE LAST ONE", bottom: "IS MY FAVORITE EDIT", color: "#ffffff" },
    mount(root, p) {
      const mk = (txt, y) => { const n = el("div", `position:absolute;left:40px;right:40px;top:${y}px;text-align:center;font:400 92px/1 ${ET};color:${p.color};text-transform:uppercase;letter-spacing:1px;text-shadow:0 4px 20px rgba(0,0,0,.45);`, root); return spans(n, chars(txt)); };
      const a = mk(p.top, 200), b = mk(p.bottom, 1620);
      return {
        update(t, dur) {
          const o = out(t, dur);
          [a, b].forEach((ls, j) => ls.forEach((s, i) => { const st = j * 0.25 + i * 0.022, q = ease.outCubic(seg(t, st, st + 0.25)); fx(s, { op: q * (1 - o), y: lerp(j ? 60 : -60, 0, q) }); }));
        },
      };
    },
  };

  const et_scramble = {
    label: "Letter scramble",
    defaults: { word: "DISCIPLINE", color: "#ffffff", accent: "#00ff9c", y: 0.66 },
    mount(root, p) {
      const W = chars(p.word), fs = Math.min(190, Math.floor(980 / (W.length * 0.6)));
      const box = center(root, 540, 1920 * p.y, `white-space:nowrap;font:400 ${fs}px/1 ${ET};text-transform:uppercase;`);
      const ls = spans(box, W.map(() => " "));
      const POOL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*";
      return {
        update(t, dur) {
          const o = out(t, dur), tick = Math.floor(t * 24);
          ls.forEach((s, i) => {
            const done = t > 0.2 + i * 0.07, started = t > i * 0.03;
            s.textContent = !started ? " " : done ? W[i] : POOL[Math.floor(rand(tick * 31 + i) * POOL.length)];
            s.style.color = done ? p.color : p.accent;
            s.style.opacity = 1 - o;
          });
        },
      };
    },
  };

  const et_mask_bar = {
    label: "Bar wipe reveal",
    defaults: { word: "RIGHT NOW", color: "#ffffff", bar: "#ff3d00", y: 0.60 },
    mount(root, p) {
      const Y = 1920 * p.y, fs = Math.min(200, Math.floor(980 / (chars(p.word).length * 0.55)));
      const wrap = el("div", `position:absolute;left:0;right:0;top:${Y - fs * 0.6}px;height:${fs * 1.2}px;`, root);
      const txt = el("div", `position:absolute;left:0;right:0;top:${fs * 0.1}px;text-align:center;font:400 ${fs}px/1 ${ET};color:${p.color};text-transform:uppercase;white-space:nowrap;`, wrap, esc(p.word));
      const bar = el("div", `position:absolute;top:0;bottom:0;background:${p.bar};`, wrap);
      return {
        update(t, dur) {
          const a = ease.inOutCubic(seg(t, 0, 0.35)), b = ease.inOutCubic(seg(t, 0.35, 0.7));
          bar.style.left = `${b * 100}%`; bar.style.right = `${(1 - a) * 100}%`;
          txt.style.clipPath = `inset(0 ${t < 0.35 ? 100 : 0}% 0 0)`;
          const o = ease.inOutCubic(seg(t, dur - 0.35, dur));
          if (o > 0) { bar.style.left = "0%"; bar.style.right = `${(1 - o) * 100}%`; txt.style.clipPath = `inset(0 0 0 ${o * 100}%)`; }
        },
      };
    },
  };

  MG.register("echo_type", "Echo type", { et_echo, et_split, et_frame_lines, et_scramble, et_mask_bar });

  /* =================================================================
     PASTEL POP: pink paper, marker lettering, doodles, stickers
     ================================================================= */
  const MK = "'Permanent Marker'" + HI, PINK = "#ffd3ea", MAG = "#ff1f8e";

  const pp_title_card = {
    label: "Pastel title card",
    defaults: { line1: "PERSONAL", line2: "MONEY", bg: PINK },
    mount(root, p) {
      const bg = el("div", `position:absolute;inset:0;background:${p.bg};background-image:radial-gradient(rgba(255,255,255,.6) 3px,transparent 3.5px);background-size:46px 46px;`, root);
      const a = el("div", `position:absolute;left:0;right:0;top:640px;text-align:center;font:400 170px/1 ${MK};color:#111;`, bg, esc(p.line1));
      const b = el("div", `position:absolute;left:0;right:0;top:820px;text-align:center;font:400 200px/1 ${MK};color:${MAG};`, bg, esc(p.line2));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.3); bg.style.opacity = ease.outCubic(seg(t, 0, 0.2)) * (1 - o);
          const qa = ease.outBack(seg(t, 0.1, 0.4)), qb = ease.outBack(seg(t, 0.3, 0.6));
          fx(a, { s: Math.max(0, qa), r: lerp(-10, -3, clamp(qa)) }); fx(b, { s: Math.max(0, qb), r: lerp(10, 2, clamp(qb)) + Math.sin(t * 4) * 1.5 });
        },
      };
    },
  };

  const pp_marker_caption = {
    label: "Marker caption",
    caption: true,
    defaults: { text: "wealth is built over time", highlight: ["wealth"], y: 0.78 },
    mount(root, p) {
      const box = center(root, 540, 1920 * p.y, "width:980px;text-align:center;");
      const hs = new Set((p.highlight || []).map(s => s.toLowerCase()));
      const ws = words(p.text).map(w => el("span", `display:inline-block;margin:6px 8px;padding:4px 18px 8px;background:#fff;border-radius:6px;transform:rotate(${(rand(w.length) - 0.5) * 6}deg);font:400 72px/1.1 ${MK};color:${hs.has(w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")) ? MAG : "#111"};box-shadow:4px 6px 0 rgba(0,0,0,.25);`, box, esc(w)));
      return {
        update(t, dur) {
          const o = out(t, dur, 0.15), step = Math.min(0.16, dur * 0.6 / Math.max(ws.length, 1));
          ws.forEach((n, i) => { const q = ease.outBack(seg(t, i * step, i * step + 0.22)); n.style.opacity = seg(t, i * step, i * step + 0.04) * (1 - o); n.style.scale = Math.max(0, q); });
        },
      };
    },
  };

  const pp_sticker = {
    label: "Paper sticker",
    defaults: { text: "WOW!", x: 0.74, y: 0.24, angle: 8 },
    mount(root, p) {
      const s = center(root, 1080 * p.x, 1920 * p.y, `padding:24px 44px;background:#fff;border:6px solid #111;border-radius:24px;font:400 110px/1 ${MK};color:${MAG};white-space:nowrap;box-shadow:12px 14px 0 #111;`);
      s.textContent = p.text;
      return {
        update(t, dur) {
          const o = out(t, dur), q = ease.outBack(seg(t, 0, 0.3));
          s.style.opacity = seg(t, 0, 0.05) * (1 - o);
          s.style.transform = `translate(-50%,-50%) scale(${Math.max(0, q) * (1 - o * 0.4)}) rotate(${p.angle + Math.sin(t * 7) * 3}deg)`;
        },
      };
    },
  };

  const pp_doodle_arrow = {
    label: "Doodle arrow",
    defaults: { x: 0.66, y: 0.40, note: "this part!", flip: false },
    mount(root, p) {
      const X = 1080 * p.x, Y = 1920 * p.y, f = p.flip ? -1 : 1;
      const d = `M ${X + f * 260} ${Y - 260} C ${X + f * 300} ${Y - 120}, ${X + f * 140} ${Y - 40}, ${X + f * 20} ${Y - 10} M ${X + f * 20} ${Y - 10} l ${f * 70} -10 M ${X + f * 20} ${Y - 10} l ${f * 40} -60`;
      const arrow = svgPath(root, d, "filter:drop-shadow(4px 5px 0 rgba(0,0,0,.25))", "#111", 14);
      const note = el("div", `position:absolute;left:${X + f * 150 - 200}px;top:${Y - 380}px;width:400px;text-align:center;font:400 70px/1 ${MK};color:${MAG};transform:rotate(-6deg);text-shadow:3px 3px 0 #fff;`, root, esc(p.note));
      return {
        update(t, dur) {
          const o = out(t, dur); arrow.draw(ease.inOutCubic(seg(t, 0.1, 0.6))); arrow.svg.style.opacity = 1 - o;
          note.style.opacity = ease.outCubic(seg(t, 0, 0.25)) * (1 - o); note.style.scale = lerp(0.6, 1, ease.outBack(seg(t, 0, 0.3)));
        },
      };
    },
  };

  const pp_scribble_circle = {
    label: "Scribble circle",
    defaults: { x: 0.5, y: 0.33, rx: 300, ry: 340, note: "" },
    mount(root, p) {
      const X = 1080 * p.x, Y = 1920 * p.y;
      let d = "";
      for (let i = 0; i <= 80; i++) {
        const a = (i / 70) * Math.PI * 2 - 1.2, wob = 1 + (rand(i * 3.1) - 0.5) * 0.05;
        d += (i ? "L" : "M") + (X + Math.cos(a) * p.rx * wob).toFixed(1) + " " + (Y + Math.sin(a) * p.ry * wob).toFixed(1) + " ";
      }
      const c = svgPath(root, d, "", MAG, 14);
      const note = p.note ? el("div", `position:absolute;left:0;right:0;top:${Y + p.ry + 30}px;text-align:center;font:400 76px ${MK};color:#fff;text-shadow:4px 4px 0 ${MAG};`, root, esc(p.note)) : null;
      return {
        update(t, dur) {
          const o = out(t, dur); c.draw(ease.inOutCubic(seg(t, 0, 0.6))); c.svg.style.opacity = 1 - o;
          if (note) note.style.opacity = ease.outCubic(seg(t, 0.45, 0.7)) * (1 - o);
        },
      };
    },
  };

  MG.register("pastel_pop", "Pastel pop", { pp_title_card, pp_marker_caption, pp_sticker, pp_doodle_arrow, pp_scribble_circle });
})();
