// decks/main/deck.js — Minimal Runnable Web Deck Starter
import { bootDeck } from "../../engine/deck.js";
import sceneIntro from "./scenes/01-intro.js";

import sfxPaper from "../../assets/sfx/paper.mp3";
import sfxClick from "../../assets/sfx/click.mp3";
import sfxThud from "../../assets/sfx/thud.mp3";
import sfxShutter from "../../assets/sfx/shutter.mp3";

const FONTS = [
  ["Unbounded", "unbounded-300.woff2", { weight: "300" }],
  ["Unbounded", "unbounded-700.woff2", { weight: "700" }],
  ["Geist", "geist-latin.woff2", { weight: "100 900" }],
  ["Geist Mono", "geist-mono-latin.woff2", { weight: "100 900" }],
  ["Newsreader", "newsreader-roman.woff2", { weight: "200 800" }],
  ["Newsreader", "newsreader-italic.woff2", { weight: "200 800", style: "italic" }],
];

const SFX_PACK = {
  paper: sfxPaper,
  click: sfxClick,
  thud: sfxThud,
  shutter: sfxShutter,
};

(async () => {
  const headless = new URLSearchParams(location.search).get("headless") === "1";

  const deck = await bootDeck({
    canvas: document.getElementById("stage"),
    uiRoot: document.getElementById("ui"),
    title: document.title,
    fonts: FONTS,
    scenes: [
      {
        ...sceneIntro,
        create(ctx) {
          for (const [name, src] of Object.entries(SFX_PACK)) {
            ctx.audio.loadClip(name, src, { replacesCue: name === "click" });
          }
          return sceneIntro.create(ctx);
        },
      },
    ],
    headless,
  });

  if (!headless) window.__DECK = deck;
})();
