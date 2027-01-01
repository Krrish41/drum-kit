import { createBeat } from "./beat.js";
import { createPicture } from "./picture.js";
import { createPowder, dropDust, fillLetter } from "./powder.js";
import { openSound, playSound } from "./sound.js";

const LETTER_SIZE = 0.64; // of the width of a drum
const HITS_EACH = 3;
const HIT_SECONDS = 2.5;

const main = document.querySelector("main");
const buttons = [...document.querySelectorAll(".drum")];
const beatButton = document.querySelector("#beat");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const colors = buttons.map((button) => {
  const hex = button.style.getPropertyValue("--powder").trim();
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
});

let scene = null;
let stopBeat = null;

function hitDrum(button, { x = 0, y = 0, isPlanned = false } = {}) {
  if (!isPlanned) {
    playSound(button.dataset.key).catch((error) => console.error(`The sound of ${button.ariaLabel} is missing.`, error));
  }
  button.classList.add("pressed");
  clearTimeout(button.release);
  button.release = setTimeout(() => button.classList.remove("pressed"), 130);
  scene?.hit(buttons.indexOf(button), x, y);
}

// A little beside the middle, because nobody hits the same place twice.
function somewhere() {
  const angle = Math.random() * Math.PI * 2;
  const far = Math.random() * 0.4;
  return { x: Math.cos(angle) * far, y: Math.sin(angle) * far };
}

for (const button of buttons) {
  // Not on click: that would come only when the finger goes up again.
  button.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const box = button.getBoundingClientRect();
    hitDrum(button, { x: ((event.clientX - box.left) / box.width) * 2 - 1, y: ((event.clientY - box.top) / box.height) * 2 - 1 });
  });
  button.addEventListener("click", (event) => {
    if (event.detail === 0) hitDrum(button, somewhere()); // Enter, the space bar or a screen reader
  });
}

document.addEventListener("keydown", (event) => {
  const button = buttons.find(({ dataset }) => dataset.key === event.key.toLowerCase());
  const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
  if (button && !event.repeat && !isShortcut) hitDrum(button, somewhere());
});

async function switchBeat(isOn) {
  beatButton.setAttribute("aria-pressed", String(isOn));
  beatButton.textContent = isOn ? "Stop the beat" : "Play a beat";
  stopBeat?.();
  stopBeat = null;
  if (!isOn) return;
  const context = await openSound();
  if (stopBeat || beatButton.getAttribute("aria-pressed") === "false") return;
  stopBeat = createBeat(context, playSound, (key) => hitDrum(buttons.find(({ dataset }) => dataset.key === key), { ...somewhere(), isPlanned: true }));
}

beatButton.addEventListener("click", () => switchBeat(beatButton.getAttribute("aria-pressed") === "false"));
document.addEventListener("visibilitychange", () => document.hidden && switchBeat(false));
document.querySelector("#clean").addEventListener("click", () => scene?.clean());

function createScene() {
  const canvas = document.querySelector("#picture");
  const picture = createPicture(canvas, colors);
  const powder = createPowder();
  const clouds = [];
  const hits = new Float32Array(buttons.length * HITS_EACH * 4);
  let recent = [];
  let drums = [];
  let line = 0;
  let shape = "";
  let wipes = 0;
  let before = 0;
  let frame = 0;
  let grainSize = 2;

  function measure() {
    const area = document.body.getBoundingClientRect();
    const end = main.getBoundingClientRect().bottom - area.top;
    const now = `${area.width} ${area.height} ${end}`;
    if (now === shape) return;
    shape = now;
    line = end;
    drums = buttons.map((button) => {
      const box = button.getBoundingClientRect();
      return { x: box.left - area.left + box.width / 2, y: box.top - area.top + box.height / 2, r: box.width / 2 };
    });
    const size = drums[0].r * 2;
    grainSize = Math.max(1.9, size / 98);
    // Grains lie closer than their width, so that they make a heap.
    const density = (size / (grainSize * 0.54)) ** 2;
    powder.setLetters(drums, buttons.map((button) => fillLetter(paintLetter(button.textContent.trim()[0]), density)));
    picture.resize(area.width, area.height, Math.min(1.5, devicePixelRatio));
  }

  function view(now) {
    recent = recent.filter((hit) => now - hit.at < HIT_SECONDS);
    hits.fill(0);
    buttons.forEach((_, index) => {
      recent.filter((hit) => hit.index === index).slice(-HITS_EACH).forEach((hit, i) => {
        hits.set([hit.x, hit.y, now - hit.at, hit.force], (index * HITS_EACH + i) * 4);
      });
    });
    return {
      drums: drums.flatMap(({ x, y, r }, i) => [x, y, r, buttons[i].classList.contains("cymbal") ? 1 : 0]),
      line, hits, grains: powder.grains, dust: powder.dust, clouds, grainSize,
    };
  }

  function moveClouds(seconds) {
    for (const cloud of clouds) {
      cloud.age += seconds;
      const slower = Math.exp(-3.2 * seconds);
      cloud.vx *= slower;
      cloud.vy *= slower;
      cloud.x += cloud.vx * seconds;
      cloud.y += cloud.vy * seconds;
      cloud.size += cloud.grows * seconds;
      cloud.alpha = cloud.strength * Math.min(1, cloud.age * 14) * Math.max(0, 1 - cloud.age / cloud.lasts) ** 1.5;
    }
    for (let i = clouds.length - 1; i >= 0; i -= 1) {
      if (clouds[i].age >= clouds[i].lasts) clouds.splice(i, 1);
    }
  }

  function drawFrame(time) {
    frame = 0;
    const now = time / 1000;
    // A covered window gets few frames. The powder then waits and doesn't jump.
    const seconds = Math.min(0.04, before ? now - before : 0.016);
    before = now;
    const landed = powder.step(seconds, now);
    if (landed.length) picture.stain(landed);
    moveClouds(seconds);
    if (wipes > 0) {
      wipes -= 1;
      picture.wipe(wipes === 0);
    }
    picture.draw(view(now));
    if (!powder.isStill || clouds.length || recent.length || wipes) wake();
    else before = 0;
  }

  // Draws only as long as something moves.
  function wake() {
    if (!frame) frame = requestAnimationFrame(drawFrame);
  }

  function hit(index, x, y) {
    const drum = drums[index];
    const place = { x: drum.x + x * drum.r, y: drum.y + y * drum.r };
    const count = Math.round(Math.min(720, drum.r * 4.2));
    if (reducedMotion.matches) {
      picture.stain(dropDust(index, drum, place.x, place.y, count));
      wake();
      return;
    }
    const now = performance.now() / 1000;
    const isKick = buttons[index].dataset.key === "l";
    recent.push({ index, x, y, at: now, force: isKick ? 1.25 : 1 });
    powder.hit(index, drum, place.x, place.y, isKick ? 1.15 : 1, count, now);
    // The kick is felt by the whole kit.
    if (isKick) drums.forEach((other, i) => i !== index && powder.hit(i, other, other.x, other.y, 0.18, 0, now + 0.05));
    for (let i = 0; i < 16; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = drum.r * (0.6 + Math.random() * 4.2);
      clouds.push({
        drum: index, x: place.x, y: place.y, z: 40, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, shade: Math.random(), age: 0, alpha: 0,
        size: drum.r * (0.4 + Math.random() * 0.5), grows: drum.r * (0.9 + Math.random()), strength: 0.22 + Math.random() * 0.22, lasts: 0.55 + Math.random() * 0.7,
      });
    }
    wake();
  }

  measure();
  if (picture.isTooSlow(view(0))) throw new Error("this computer draws it too slowly");
  main.classList.add("drawn");
  if (!reducedMotion.matches) powder.pour();
  const sizes = new ResizeObserver(() => {
    measure();
    wake();
  });
  sizes.observe(main);
  sizes.observe(document.body);
  canvas.addEventListener("webglcontextlost", () => {
    main.classList.remove("drawn");
    canvas.remove();
    scene = null;
  });
  wake();
  return {
    hit,
    clean() {
      wipes = reducedMotion.matches ? 1 : 26;
      wake();
    },
  };
}

function paintLetter(letter) {
  const canvas = new OffscreenCanvas(220, 220);
  const pen = canvas.getContext("2d");
  pen.font = `${220 * LETTER_SIZE}px "Bowlby One"`;
  pen.textAlign = "center";
  const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = pen.measureText(letter);
  pen.fillText(letter, 110, 106 + (up - down) / 2);
  return pen.getImageData(0, 0, 220, 220);
}

try {
  await document.fonts.load('20px "Bowlby One"');
  scene = createScene();
} catch (error) {
  // The drums of the page itself stay, and everything can be played.
  document.querySelector("#picture").remove();
  document.querySelector("#clean").hidden = true;
  console.info("Drum Kit without powder:", error.message);
}
