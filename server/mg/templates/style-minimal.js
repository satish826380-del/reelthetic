/*
  Style pack: Clean minimal (Apple-style)
  Thin white type, soft blur fades, frosted glass, lots of space.
  Load after templates.js.
*/
(function () {
  "use strict";
  const { el, esc, icon } = MG.util, { ease, seg, clamp, lerp } = MG;
  const FONT = "'Inter',system-ui,sans-serif";
  const soft = (n, p, dy = 24) => {           // blur-fade a node in by p (0..1)
    n.style.opacity = p;
    n.style.filter = `blur(${(1 - p) * 16}px)`;
    n.style.transform = `translateY(${(1 - p) * dy}px)`;
  };
  const glass = "background:rgba(255,255,255,.14);border:1.5px solid rgba(255,255,255,.35);backdrop-filter:blur(26px) saturate(1.4);-webkit-backdrop-filter:blur(26px) saturate(1.4);box-shadow:0 20px 60px rgba(0,0,0,.25);";

  /* 1. min_caption: one phrase at a time, lowercase, one word in semibold. */
  const min_caption = {
    caption: true,
    label: "Soft caption",
    defaults: { text: "simplicity is the ultimate sophistication", bold: "simplicity", y: 0.74 },
    mount(root, p) {
      const box = el("div", `position:absolute;left:90px;right:90px;top:${p.y * 100}%;transform:translateY(-50%);text-align:center;font:300 64px/1.25 ${FONT};color:#fff;letter-spacing:-.5px;text-shadow:0 2px 24px rgba(0,0,0,.45);text-wrap:balance;`, root);
      const boldSet = new Set(String(p.bold || "").toLowerCase().split(/\s+/).filter(Boolean));
      const words = String(p.text).split(/\s+/).map(w => el("span", `display:inline-block;margin:0 .14em;${boldSet.has(w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")) ? "font-weight:650;" : ""}`, box, esc(w)));
      return {
        update(t, dur) {
          const out = ease.inCubic(seg(t, dur - 0.35, dur));
          words.forEach((w, i) => {
            const pi = ease.outCubic(seg(t, i * 0.07, i * 0.07 + 0.5));
            soft(w, pi * (1 - out), 18);
          });
        },
      };
    },
  };

  /* 2. min_title: centered title, a hairline draws across, subtitle fades. */
  const min_title = {
    label: "Title card",
    defaults: { title: "Less, but better.", subtitle: "chapter one", dim: true },
    mount(root, p) {
      const shade = el("div", "position:absolute;inset:0;background:radial-gradient(70% 50% at 50% 50%,rgba(0,0,0,.25),rgba(0,0,0,.6));", root);
      const wrap = el("div", "position:absolute;left:80px;right:80px;top:50%;transform:translateY(-50%);text-align:center;color:#fff;", root);
      const sub = el("div", `font:500 34px ${FONT};letter-spacing:.5px;color:rgba(255,255,255,.7);margin-bottom:28px;`, wrap, esc(p.subtitle));
      const title = el("div", `font:600 112px/1.05 ${FONT};letter-spacing:-3px;text-wrap:balance;`, wrap, esc(p.title));
      const line = el("div", "height:2px;width:420px;margin:40px auto 0;background:rgba(255,255,255,.8);transform-origin:center;", wrap);
      if (!p.dim) shade.style.display = "none";
      return {
        update(t, dur) {
          const out = ease.inCubic(seg(t, dur - 0.4, dur));
          shade.style.opacity = ease.outCubic(seg(t, 0, 0.5)) * (1 - out);
          soft(title, ease.outCubic(seg(t, 0.1, 0.8)) * (1 - out), 30);
          title.style.letterSpacing = `${lerp(6, -3, ease.outCubic(seg(t, 0.1, 1.2)))}px`;
          soft(sub, ease.outCubic(seg(t, 0.5, 1.0)) * (1 - out), 10);
          line.style.transform = `scaleX(${ease.inOutCubic(seg(t, 0.6, 1.3)) * (1 - out)})`;
        },
      };
    },
  };

  /* 3. min_stat: thin big number counting up, label, thin progress bar. */
  const min_stat = {
    label: "Stat counter",
    defaults: { value: 87, prefix: "", suffix: "%", label: "of people never finish", decimals: 0, y: 0.68 },
    mount(root, p) {
      const wrap = el("div", `position:absolute;left:120px;right:120px;top:${p.y * 100}%;transform:translateY(-50%);color:#fff;text-shadow:0 2px 30px rgba(0,0,0,.4);`, root);
      const num = el("div", `font:200 230px/1 ${FONT};letter-spacing:-8px;font-variant-numeric:tabular-nums;`, wrap);
      const label = el("div", `font:400 46px ${FONT};color:rgba(255,255,255,.85);margin-top:10px;`, wrap, esc(p.label));
      const track = el("div", "height:6px;border-radius:3px;background:rgba(255,255,255,.22);margin-top:36px;overflow:hidden;", wrap);
      const bar = el("div", "height:100%;width:100%;background:#fff;border-radius:3px;transform-origin:left;", track);
      const pct = clamp(Number(p.value) / (p.suffix === "%" ? 100 : Number(p.max || p.value || 1)));
      return {
        update(t, dur) {
          const out = ease.inCubic(seg(t, dur - 0.35, dur));
          const pc = ease.outExpo(seg(t, 0.15, Math.min(1.6, dur * 0.7)));
          num.textContent = `${p.prefix}${(Number(p.value) * pc).toFixed(p.decimals)}${p.suffix}`;
          soft(num, ease.outCubic(seg(t, 0, 0.4)) * (1 - out), 20);
          soft(label, ease.outCubic(seg(t, 0.3, 0.8)) * (1 - out), 12);
          track.style.opacity = seg(t, 0.2, 0.5) * (1 - out);
          bar.style.transform = `scaleX(${pct * pc})`;
        },
      };
    },
  };

  /* 4. min_list: frosted glass card, items check off one by one. */
  const min_list = {
    label: "Glass checklist",
    defaults: { title: "What you need", items: ["A clear idea", "One good light", "Patience"], y: 0.62 },
    mount(root, p) {
      const items = (p.items || []).slice(0, 5);
      const card = el("div", `position:absolute;left:110px;right:110px;top:${p.y * 100}%;transform:translateY(-50%);padding:56px 60px;border-radius:48px;${glass}color:#fff;`, root);
      const title = el("div", `font:600 54px ${FONT};letter-spacing:-1px;margin-bottom:30px;`, card, esc(p.title));
      const rows = items.map(txt => {
        const r = el("div", `display:flex;align-items:center;gap:26px;font:400 46px/1.3 ${FONT};padding:16px 0;border-top:1px solid rgba(255,255,255,.2);`, card);
        const dot = el("div", "flex:none;width:54px;height:54px;border-radius:50%;border:2px solid rgba(255,255,255,.7);display:grid;place-items:center;", r);
        const tick = el("div", "", dot, icon("check", 32, "#fff", 2.6));
        el("span", "", r, esc(txt));
        return { r, dot, tick };
      });
      return {
        update(t, dur) {
          const out = ease.inCubic(seg(t, dur - 0.35, dur));
          const pc = ease.outCubic(seg(t, 0, 0.5));
          card.style.opacity = pc * (1 - out);
          card.style.transform = `translateY(-50%) scale(${lerp(0.94, 1, pc) - out * 0.04})`;
          card.style.filter = `blur(${(1 - pc) * 12}px)`;
          soft(title, ease.outCubic(seg(t, 0.2, 0.6)), 10);
          const span = Math.max(0.3, (dur - 1.2) / Math.max(items.length, 1));
          rows.forEach((o, i) => {
            const st = 0.45 + i * span;
            soft(o.r, ease.outCubic(seg(t, st, st + 0.4)), 14);
            const pt = ease.outBack(seg(t, st + 0.25, st + 0.55));
            o.tick.style.transform = `scale(${Math.max(0, pt)})`;
            o.dot.style.background = `rgba(255,255,255,${0.28 * clamp(pt)})`;
          });
        },
      };
    },
  };

  /* 5. min_lower_third: glass pill with name and role, slides from left. */
  const min_lower_third = {
    label: "Lower third",
    defaults: { name: "Aman Verma", role: "Fitness coach", y: 0.80 },
    mount(root, p) {
      const pill = el("div", `position:absolute;left:70px;top:${p.y * 100}%;display:flex;align-items:center;gap:26px;padding:26px 46px 26px 26px;border-radius:999px;${glass}color:#fff;overflow:hidden;`, root);
      const dot = el("div", "width:86px;height:86px;border-radius:50%;background:linear-gradient(135deg,#fff,#cfd6df);display:grid;place-items:center;flex:none;", pill,
        `<span style="font:600 40px ${FONT};color:#222">${esc(String(p.name).trim().charAt(0).toUpperCase())}</span>`);
      const txt = el("div", "", pill);
      const nm = el("div", `font:600 48px/1.1 ${FONT};letter-spacing:-.5px;`, txt, esc(p.name));
      const rl = el("div", `font:400 34px/1.3 ${FONT};color:rgba(255,255,255,.75);`, txt, esc(p.role));
      return {
        update(t, dur) {
          const pi = ease.outExpo(seg(t, 0, 0.7)), out = ease.inCubic(seg(t, dur - 0.4, dur));
          pill.style.clipPath = `inset(0 ${(1 - pi + out) * 100}% 0 0 round 999px)`;
          pill.style.transform = `translateX(${lerp(-40, 0, pi) - out * 40}px)`;
          dot.style.transform = `scale(${ease.outBack(seg(t, 0.1, 0.5))})`;
          soft(nm, ease.outCubic(seg(t, 0.25, 0.7)) * (1 - out), 10);
          soft(rl, ease.outCubic(seg(t, 0.4, 0.85)) * (1 - out), 10);
        },
      };
    },
  };

  MG.register("minimal", "Clean minimal", { min_caption, min_title, min_stat, min_list, min_lower_third });
})();
