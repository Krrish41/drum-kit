// A beat of two bars, in sixteenths. Every letter is the key of a drum.

const BEAT = [
  "kl", "", "", "l", "j", "", "l", "", "", "l", "l", "", "j", "", "", "w",
  "l", "", "", "l", "j", "", "l", "", "l", "", "jw", "w", "ja", "a", "s", "d",
];
const STEP = 60 / 96 / 4; // seconds, at 96 beats a minute
const AHEAD = 0.12;

// The clock of the sound card keeps the time, a timer of the page would limp.
export function createBeat(context, playSound, onHit) {
  let step = 0;
  let next = context.currentTime + 0.08;
  const waiting = new Set();

  function plan() {
    while (next < context.currentTime + AHEAD) {
      for (const key of BEAT[step % BEAT.length]) {
        playSound(key, next);
        const timer = setTimeout(() => {
          waiting.delete(timer);
          onHit(key);
        }, Math.max(0, (next - context.currentTime) * 1000));
        waiting.add(timer);
      }
      step += 1;
      next += STEP;
    }
  }

  plan();
  const timer = setInterval(plan, 40);
  return function stop() {
    clearInterval(timer);
    waiting.forEach(clearTimeout);
  };
}
