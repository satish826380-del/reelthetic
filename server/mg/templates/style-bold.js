/*
  Style pack: Bold creator (Hormozi-style)
  Chunky uppercase captions with a thick outline, the active word highlighted,
  hard pops, shakes and flashes. Load after templates.js.
*/
(function () {
  "use strict";
  const { el, esc, icon } = MG.util, { ease, seg, clamp, lerp } = MG;
  const FONT = "'Montserrat',sans-serif";
  const HL = { yellow: "#ffe600", green: "#2bff6b", red: "#ff3b3b", blue: "#36c5ff" };
  const hl = c => HL[c] || c || HL.yellow;
  const stroke = (w = 10) => `-webkit-text-stroke:${w}px #000;paint-order:stroke fill;text-shadow:0 8px 0 rgba(0,0,0,.55);`;
  const shake = (t, amt) => `translate(${Math.sin(t * 90) * amt}px,${Math.cos(t * 77) * amt}px)`;

  /* 1. bold_captions: 1-3 words on screen at a time, the spoken word pops in
     colour. Pass "words":[{w,start,end}] from your transcript for exact sync;
     otherwise words are spread evenly over the item. */
  const bold_captions = {
    caption: true,
    label: "Word captions",
    defaults: { text: "this one habit will change your life", highlight: ["habit", "life"], color: "yellow", perScreen: 3, y: 0.70 },
    mount(root, p) {
      const words = Array.isArray(p.words) && p.words.length
        ? p.words.map(o => ({ w: String(o.w), s: o.start, e: o.end }))
        : String(p.text).split(/\s+/).filter(Boolean).map(w => ({ w }));
      const key = w => w.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, "");
      const hset = new Set((p.highlight || []).map(s => key(String(s))));
      const per = Math.max(1, p.perScreen | 0 || 3);
      const box = el("div", `position:absolute;left:60px;right:60px;top:${p.y * 100}%;transform:translateY(-50%);text-align:center;font:900 112px/1.08 ${FONT};text-transform:uppercase;color:#fff;letter-spacing:-1px;${stroke(12)}`, root);
      let shown = -1, spans = [];
      return {
        update(t, dur) {
          if (words[0] && words[0].s == null) words.forEach((o, i) => { o.s = (dur / words.length) * i; o.e = (dur / words.length) * (i + 1); });
          let idx = words.findIndex(o => t >= o.s && t < o.e); if (idx < 0) idx = t >= dur - 0.01 ? words.length - 1 : 0;
          const group = Math.floor(idx / per);
          if (group !== shown) {
            shown = group; box.innerHTML = "";
            spans = words.slice(group * per, group * per + per).map(o => el("span", "display:inline-block;margin:0 .2em;", box, esc(o.w)));
          }
          spans.forEach((s, j) => {
            const o = words[group * per + j];
            const active = o === words[idx];
            const pi = ease.outBack(seg(t, o.s, o.s + 0.14));
            s.style.color = hset.has(key(o.w)) ? hl(p.color) : "#fff";
            s.style.visibility = t >= o.s ? "visible" : "hidden";
            s.style.transform = `scale(${t >= o.s ? lerp(0.6, active ? 1.12 : 1, clamp(pi)) : 0.6}) rotate(${active ? -2 : 0}deg)`;
          });
          box.style.opacity = 1 - seg(t, dur - 0.08, dur);
        },
      };
    },
  };

  /* 2. bold_sticker: big icon or emoji sticker slaps on with a white border,
     wobble, and an optional label underneath. */
  const bold_sticker = {
    label: "Sticker pop",
    defaults: { icon: "money", text: "", label: "FREE MONEY", color: "green", x: 0.5, y: 0.36 },
    mount(root, p) {
      const c = hl(p.color);
      const wrap = el("div", `position:absolute;left:${p.x * 1080 - 230}px;top:${p.y * 1920 - 230}px;width:460px;text-align:center;`, root);
      const disc = el("div", `width:380px;height:380px;margin:auto;border-radius:50%;background:${c};border:16px solid #fff;box-shadow:0 18px 0 rgba(0,0,0,.35),0 0 0 6px #000;display:grid;place-items:center;`, wrap,
        p.text ? `<span style="font:900 200px/1 ${FONT};color:#000">${esc(p.text)}</span>` : icon(p.icon, 230, "#000", 2.4));
      const lab = p.label ? el("div", `display:inline-block;margin-top:30px;padding:10px 34px;background:#000;color:#fff;font:900 72px/1.1 ${FONT};text-transform:uppercase;white-space:nowrap;transform:rotate(-3deg);`, wrap, esc(p.label)) : null;
      return {
        update(t, dur) {
          const pi = ease.outBack(seg(t, 0, 0.28)), out = ease.inCubic(seg(t, dur - 0.22, dur));
          disc.style.transform = `scale(${Math.max(0, lerp(1.9, 1, clamp(pi)) * (1 - out) * (pi > 0 ? 1 : 0))}) rotate(${lerp(-30, 0, clamp(pi)) + Math.sin(t * 6) * 4}deg)`;
          disc.style.opacity = seg(t, 0, 0.05) * (1 - out);
          if (lab) { const pl = ease.outBack(seg(t, 0.2, 0.45)); lab.style.transform = `rotate(-3deg) scale(${Math.max(0, pl) * (1 - out)})`; }
        },
      };
    },
  };

  /* 3. bold_counter: huge number ticks up fast, screen shakes when it lands. */
  const bold_counter = {
    label: "Money counter",
    defaults: { from: 0, to: 100000, prefix: "₹", suffix: "", label: "IN 30 DAYS", color: "green", y: 0.66 },
    mount(root, p) {
      const c = hl(p.color);
      const wrap = el("div", `position:absolute;left:40px;right:40px;top:${p.y * 100}%;transform:translateY(-50%);text-align:center;`, root);
      const num = el("div", `font:900 190px/1 ${FONT};color:${c};letter-spacing:-4px;font-variant-numeric:tabular-nums;${stroke(14)}`, wrap);
      const lab = el("div", `font:900 70px ${FONT};color:#fff;text-transform:uppercase;margin-top:8px;${stroke(8)}`, wrap, esc(p.label));
      const fmt = n => Math.round(n).toLocaleString("en-IN");
      return {
        update(t, dur) {
          const land = Math.min(1.1, dur * 0.55);
          const pc = ease.outCubic(seg(t, 0.05, land));
          num.textContent = p.prefix + fmt(lerp(Number(p.from), Number(p.to), pc)) + p.suffix;
          const hit = seg(t, land, land + 0.25);
          const out = ease.inCubic(seg(t, dur - 0.2, dur));
          const amt = hit > 0 && hit < 1 ? 14 * (1 - hit) : 0;
          num.style.transform = `${shake(t, amt)} scale(${(pc < 1 ? lerp(0.7, 1, pc) : 1 + 0.12 * Math.sin(Math.PI * hit)) * (1 - out)})`;
          num.style.opacity = seg(t, 0, 0.08);
          const pl = ease.outBack(seg(t, land - 0.1, land + 0.2));
          lab.style.transform = `scale(${Math.max(0, pl) * (1 - out)})`;
        },
      };
    },
  };

  /* 4. bold_vs: two cards slam in from left and right (red X / green check). */
  const bold_vs = {
    label: "VS compare",
    defaults: { left: "Scrolling", right: "Building", leftLabel: "BROKE", rightLabel: "RICH", y: 0.40 },
    mount(root, p) {
      const top = p.y * 1920 - 260;
      const card = (side, word, label, col, ic) => {
        const x = side === "l" ? 60 : 560;
        const c = el("div", `position:absolute;left:${x}px;top:${top}px;width:460px;height:520px;border-radius:36px;background:${col};border:10px solid #000;box-shadow:0 16px 0 rgba(0,0,0,.4);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;color:#fff;`, root);
        el("div", "width:150px;height:150px;border-radius:50%;background:#fff;display:grid;place-items:center;border:8px solid #000;", c, icon(ic, 100, "#000", 3.4));
        el("div", `font:900 ${Math.min(66, Math.floor(400 / (String(word).length * 0.72)))}px/1 ${FONT};text-transform:uppercase;text-align:center;padding:0 16px;white-space:nowrap;${stroke(8)}`, c, esc(word));
        if (label) el("div", `font:900 44px ${FONT};padding:6px 20px;background:#000;border-radius:10px;`, c, esc(label));
        return c;
      };
      const L = card("l", p.left, p.leftLabel, "#ff3b3b", "cross");
      const R = card("r", p.right, p.rightLabel, "#18c64a", "check");
      const vs = el("div", `position:absolute;left:440px;top:${top + 180}px;width:200px;height:160px;display:grid;place-items:center;font:900 120px/1 ${FONT};font-style:italic;color:#ffe600;${stroke(12)}z-index:2;`, root, "VS");
      const flash = el("div", "position:absolute;inset:0;background:#fff;pointer-events:none;", root);
      return {
        update(t, dur) {
          const out = ease.inCubic(seg(t, dur - 0.25, dur));
          const pl = ease.outBack(seg(t, 0, 0.3)), pr = ease.outBack(seg(t, 0.25, 0.55));
          L.style.transform = `translateX(${lerp(-700, 0, clamp(pl))}px) rotate(${lerp(-20, -4, clamp(pl))}deg) scale(${1 - out})`;
          R.style.transform = `translateX(${lerp(700, 0, clamp(pr))}px) rotate(${lerp(20, 4, clamp(pr))}deg) scale(${1 - out})`;
          L.style.opacity = seg(t, 0, 0.05) * (1 - out); R.style.opacity = seg(t, 0.25, 0.3) * (1 - out);
          const pv = ease.outBack(seg(t, 0.5, 0.75));
          vs.style.transform = `scale(${Math.max(0, lerp(3, 1, clamp(pv))) * (pv > 0 ? 1 : 0) * (1 - out)}) rotate(${-8 + Math.sin(t * 8) * 3}deg)`;
          flash.style.opacity = 0.7 * (1 - seg(t, 0.5, 0.65)) * (t >= 0.5 ? 1 : 0);
        },
      };
    },
  };

  /* 5. bold_banner: tilted tape banner slams across with a flash and a
     light screen shake. Great for "MISTAKE #1", "STOP", "WATCH THIS". */
  const bold_banner = {
    label: "Slam banner",
    defaults: { text: "MISTAKE #1", sub: "", color: "yellow", angle: -6, y: 0.30 },
    mount(root, p) {
      const c = hl(p.color);
      const band = el("div", `position:absolute;left:-120px;right:-120px;top:${p.y * 1920 - 120}px;height:240px;background:${c};border-top:10px solid #000;border-bottom:10px solid #000;display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 20px 0 rgba(0,0,0,.35);`, root);
      const txt = el("div", `font:900 150px/1 ${FONT};color:#000;text-transform:uppercase;letter-spacing:-3px;white-space:nowrap;`, band, esc(p.text));
      if (p.sub) el("div", `font:800 44px ${FONT};color:#000;text-transform:uppercase;margin-top:6px;`, band, esc(p.sub));
      const flash = el("div", `position:absolute;inset:0;background:${c};mix-blend-mode:screen;pointer-events:none;`, root);
      return {
        update(t, dur) {
          const pi = ease.outExpo(seg(t, 0, 0.22)), out = ease.inCubic(seg(t, dur - 0.25, dur));
          const hit = seg(t, 0.2, 0.45);
          band.style.transform = `${shake(t, hit > 0 && hit < 1 ? 10 * (1 - hit) : 0)} translateX(${lerp(-1400, 0, pi) + out * 1400}px) rotate(${p.angle}deg)`;
          txt.style.transform = `scale(${lerp(1.35, 1, ease.outCubic(seg(t, 0.15, 0.4)))})`;
          flash.style.opacity = 0.55 * (1 - seg(t, 0.18, 0.4)) * (t >= 0.18 ? 1 : 0);
        },
      };
    },
  };

  MG.register("bold", "Bold creator", { bold_captions, bold_sticker, bold_counter, bold_vs, bold_banner });
})();
