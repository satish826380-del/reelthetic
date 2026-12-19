/*
  Style pack: captions
  Plain captions, one transcript segment per item. Used as the fallback when the edit plan
  can't be validated. Load after templates.js.
*/
(function () {
  "use strict";
  const { el, esc } = MG.util, { ease, seg } = MG;

  /* caption_line: one phrase, words fade up one after another. props: { text, y } */
  const caption_line = {
    caption: true,
    label: "Caption line",
    defaults: { text: "", y: 0.76 },
    mount(root, p) {
      const box = el("div", `position:absolute;left:80px;right:80px;top:${p.y * 100}%;transform:translateY(-50%);text-align:center;font:800 62px/1.22 'Montserrat','Mukta',sans-serif;color:#fff;text-shadow:0 3px 18px rgba(0,0,0,.6),0 0 2px rgba(0,0,0,.8);text-wrap:balance;`, root);
      const words = String(p.text).split(/\s+/).filter(Boolean).map(w => el("span", "display:inline-block;margin:0 .13em;", box, esc(w)));
      return {
        update(t, dur) {
          const out = seg(t, dur - 0.2, dur);
          const step = Math.min(0.12, (dur * 0.5) / Math.max(words.length, 1));
          words.forEach((w, i) => {
            const pi = ease.outCubic(seg(t, i * step, i * step + 0.25));
            w.style.opacity = pi * (1 - out);
            w.style.transform = `translateY(${(1 - pi) * 18}px)`;
          });
        },
      };
    },
  };

  MG.register("captions", "Captions", { caption_line });
})();
