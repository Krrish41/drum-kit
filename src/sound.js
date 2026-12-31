// Plays the seven recordings. The files are loaded at once, but nothing sounds before the first hit.

const FILES = { w: "tom-1", a: "tom-2", s: "tom-3", d: "tom-4", j: "snare", k: "crash", l: "kick-bass" };

const files = Object.fromEntries(Object.entries(FILES).map(([key, name]) => {
  const loading = fetch(new URL(`../sounds/${name}.mp3`, import.meta.url)).then((answer) => answer.arrayBuffer());
  loading.catch(() => {}); // a missing file is reported when its drum is hit
  return [key, loading];
}));

let context;
let buffers;

// Browsers allow sound only after a click or a key, so this waits for the first one.
export async function openSound() {
  if (!context) {
    context = new AudioContext({ latencyHint: "interactive" });
    buffers = Object.fromEntries(Object.entries(files).map(([key, loading]) => [key, loading.then((file) => context.decodeAudioData(file))]));
  }
  if (context.state === "suspended") await context.resume();
  return context;
}

// Every hit gets its own player, so that fast hits overlap.
export async function playSound(key, at = 0) {
  await openSound();
  const player = new AudioBufferSourceNode(context, { buffer: await buffers[key] });
  player.connect(context.destination);
  player.start(at);
}
