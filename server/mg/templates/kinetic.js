// Kinetic typography for speech highlights. Every frame is seekable.
(function () {
  const { el, esc, fx, center, spans, chars } = MG.util;
  const { ease, seg } = MG;

  function orbit(pulse) {
    return {
      label: pulse ? "Pulse meter" : "Neon orbit",
      defaults: { word: "Momentum" },
      mount(root, p) {
        const stage = center(root, 540, 390, "width:920px;height:510px;display:grid;place-items:center;");
        stage.dataset.graphic = "";
        const color = pulse ? "#ff98ee" : "#67ffda";
        const glow = el("div", "position:absolute;inset:0;background:radial-gradient(ellipse,#07122af5 18%,#07122aa8 44%,transparent 70%);", stage);
        const marks = Array.from({ length: pulse ? 36 : 3 }, (_, i) => {
          if (pulse) return el("div", "position:absolute;bottom:84px;border-radius:6px;transform-origin:bottom;width:12px;height:84px;background:linear-gradient(#fff," + color + ");left:" + (104 + i * 20) + "px;", stage);
          const ring = el("div", "position:absolute;width:810px;height:300px;border:3px solid " + color + "88;border-radius:50%;box-shadow:0 0 18px " + color + "55,inset 0 0 12px " + color + "44;", stage);
          el("div", "position:absolute;top:50%;left:-12px;background:white;width:20px;height:20px;border-radius:50%;box-shadow:0 0 30px 7px " + color + ";", ring);
          return ring;
        });
        const title = el("div", "position:relative;white-space:nowrap;font:900 148px/1.24 Inter,Mukta,sans-serif;letter-spacing:-.04em;color:white;text-shadow:0 5px 9px #060823,0 0 32px " + color + "aa;", stage, esc(p.word));
        title.style.fontSize = Math.min(148, 148 * 780 / title.scrollWidth) + "px";
        return { update(t, d) {
          const entry = ease.outExpo(seg(t, 0, .62)), exit = ease.inCubic(seg(t, d - .32, d));
          fx(glow, { s: entry, op: 1 - exit });
          marks.forEach((m, i) => {
            if (pulse) {
              const amp = .12 + .86 * Math.pow(Math.cos(i * .32 + t * 5), 2);
              m.style.transform = "scaleY(" + amp * ease.outCubic(seg(t, i * .01, .32 + i * .01)) * (1 - exit) + ")";
            } else {
              fx(m, { r: (i - 1) * (20 + 7 * Math.sin(t * 2)) + 98 * (1 - entry) + 48 * exit, s: entry * (1 - exit * .35) });
            }
          });
          fx(title, { s: .72 + .28 * ease.outBack(seg(t, .04, .45)), op: entry * (1 - exit), y: 46 * (1 - entry) - 32 * exit, blur: 7 * (1 - entry) });
        } };
      }
    };
  }

  function tape(reverse) {
    return {
      label: reverse ? "Ribbon wipe" : "Kinetic tape",
      defaults: { word: "Focus" },
      mount(root, p) {
        const stage = center(root, 540, 410, "white-space:nowrap;");
        const deck = el("div", "position:relative;transform:rotate(" + (reverse ? 4 : -5) + "deg);", stage);
        const accent = reverse ? "#ff6834" : "#d4ff35";
        const strip = el("div", "position:absolute;inset:0;background:#10111a;border:3px solid " + accent + ";", deck);
        const face = el("div", "position:relative;overflow:hidden;background:" + accent + ";color:#11121a;padding:8px 50px;font:400 182px/1.32 Anton,Mukta,sans-serif;text-transform:uppercase;", deck);
        const letters = spans(face, chars(p.word));
        if (face.scrollWidth > 900) face.style.fontSize = 182 * 800 / (face.scrollWidth - 100) + "px";
        const glint = el("div", "position:absolute;inset:0;background:linear-gradient(115deg,transparent 40%,#ffffff99 50%,transparent 60%);", face);
        return { update(t, d) {
          const open = ease.outExpo(seg(t, 0, .48)), close = ease.inCubic(seg(t, d - .28, d));
          const crop = (1 - open) * 100, tail = close * 100;
          deck.style.clipPath = "inset(-30% " + (reverse ? tail : crop) + "% -30% " + (reverse ? crop : tail) + "%)";
          fx(strip, { r: (reverse ? -1 : 1) * open * 8, y: open * 14 });
          letters.forEach((letter, i) => {
            const delay = .075 + .24 * (reverse ? letters.length - i - 1 : i) / letters.length;
            fx(letter, { y: (reverse ? -220 : 220) * (1 - ease.outBack(seg(t, delay, delay + .4))) });
          });
          glint.style.transform = "translateX(" + (seg(t, .52, 1.4) * 200 - 100) + "%)";
        } };
      }
    };
  }
  MG.register("orbit", "Neon orbit", { orbit_rings: orbit(false), orbit_pulse: orbit(true) });
  MG.register("kinetic", "Kinetic tape", { tape_slam: tape(false), tape_wipe: tape(true) });
})();
