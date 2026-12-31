// The powder: grains that form the letters, and dust that flies away and stays where it lands.
// Places are in CSS pixels, z is the height above the skin. Nothing in here draws.

const GRAVITY = 2400;
const WAVE_SPEED = 2600; // how fast a hit runs through the skin
const TREMBLE = 0.2; // a weaker push doesn't scatter the grains
const REST = 0.55; // seconds on the skin before a grain starts to go home

export function createPowder(random = Math.random) {
  let grains = [];
  let dust = [];

  // One letter for each drum. The points are places from -1 to 1 inside the drum.
  function setLetters(drums, letters) {
    grains = drums.flatMap((drum, index) => letters[index].map(([x, y]) => {
      const home = { x: drum.x + x * drum.r, y: drum.y + y * drum.r };
      return {
        drum: index, home, x: home.x, y: home.y, z: 0, vx: 0, vy: 0, vz: 0, shade: random(), size: 0.75 + random() * 0.6,
        push: null, rests: 0, isHome: true,
      };
    }));
  }

  // At the start the powder falls from above into its letters.
  function pour() {
    for (const grain of grains) {
      grain.z = 350 + random() * 500 + grain.drum * 130;
      grain.x += (random() - 0.5) * 50;
      grain.y += (random() - 0.5) * 50;
      grain.isHome = false;
    }
  }

  function hit(index, drum, x, y, force, dustCount, now) {
    for (const grain of grains) {
      if (grain.drum !== index) continue;
      const far = Math.hypot(grain.x - x, grain.y - y);
      grain.push = { at: now + far / WAVE_SPEED, x, y, force: force * Math.exp((-0.9 * far) / drum.r) };
      grain.isHome = false;
    }
    for (let i = 0; i < dustCount; i += 1) {
      const angle = random() * Math.PI * 2;
      const start = Math.sqrt(random()) * drum.r * 0.55;
      const speed = drum.r * (0.5 + 5.5 * random() ** 2.4) * force;
      dust.push({
        drum: index, x: x + Math.cos(angle) * start, y: y + Math.sin(angle) * start, z: 1,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, vz: (250 + random() * 650) * force, shade: random(), size: 0.6 + random() ** 3 * 2.2,
      });
    }
  }

  // Moves everything on, and returns the dust that has landed.
  function step(seconds, now) {
    for (const grain of grains) {
      if (!grain.isHome) moveGrain(grain, seconds, now);
    }
    const landed = [];
    const drag = Math.exp(-1.5 * seconds);
    dust = dust.filter((speck) => {
      speck.vz -= GRAVITY * seconds;
      speck.vx *= drag;
      speck.vy *= drag;
      speck.x += speck.vx * seconds;
      speck.y += speck.vy * seconds;
      speck.z += speck.vz * seconds;
      if (speck.z > 0) return true;
      speck.z = 0;
      landed.push(speck);
      return false;
    });
    return landed;
  }

  function moveGrain(grain, seconds, now) {
    if (grain.push && now >= grain.push.at) {
      const { x, y, force } = grain.push;
      grain.push = null;
      if (force < TREMBLE) {
        // Only a hop on the spot, the way home goes on.
        if (grain.z === 0) Object.assign(grain, { z: 0.5, vx: 0, vy: 0, vz: force * (300 + random() * 900) });
        return;
      }
      const far = Math.hypot(grain.x - x, grain.y - y) || 1;
      const out = force * (60 + random() * 300);
      grain.vx += ((grain.x - x) / far) * out + (random() - 0.5) * 120 * force;
      grain.vy += ((grain.y - y) / far) * out + (random() - 0.5) * 120 * force;
      grain.vz = Math.max(grain.vz, 0) + force * (220 + random() * 720);
      grain.z = Math.max(grain.z, 0.5);
      grain.rests = 0;
    }
    if (grain.z > 0) {
      grain.vz -= GRAVITY * seconds;
      grain.x += grain.vx * seconds;
      grain.y += grain.vy * seconds;
      grain.z += grain.vz * seconds;
      if (grain.z > 0) return;
      const isHard = grain.vz < -260;
      grain.vz = isHard ? grain.vz * -0.28 : 0;
      grain.vx *= 0.4;
      grain.vy *= 0.4;
      grain.z = isHard ? 0.01 : 0;
      return;
    }
    if (grain.push) return;
    grain.rests += seconds;
    if (grain.rests < REST * (0.6 + grain.shade * 0.8)) return;
    const part = 1 - Math.exp(-9 * seconds);
    grain.x += (grain.home.x - grain.x) * part;
    grain.y += (grain.home.y - grain.y) * part;
    if (Math.abs(grain.home.x - grain.x) + Math.abs(grain.home.y - grain.y) < 0.3) {
      Object.assign(grain, { x: grain.home.x, y: grain.home.y, vx: 0, vy: 0, isHome: true });
    }
  }

  return {
    setLetters,
    pour,
    hit,
    step,
    get grains() { return grains; },
    get dust() { return dust; },
    get isStill() { return dust.length === 0 && grains.every((grain) => grain.isHome); },
  };
}

// Where dust would land, for people who don't want to see it fly.
export function dropDust(index, drum, x, y, count, random = Math.random) {
  return Array.from({ length: count }, () => {
    const angle = random() * Math.PI * 2;
    const far = drum.r * (0.1 + 2.6 * random() ** 2);
    return { drum: index, x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far, shade: random(), size: 0.6 + random() ** 3 * 2.2 };
  });
}

// Spreads places evenly over the dark pixels of a picture of a letter, from -1 to 1.
// The density is the number of grains that a completely dark picture would get.
export function fillLetter({ data, width, height }, density, random = Math.random) {
  const inside = [];
  for (let i = 0; i < width * height; i += 1) {
    if (data[i * 4 + 3] > 127) inside.push(i);
  }
  const count = Math.round((density * inside.length) / (width * height));
  return Array.from({ length: count }, (_, i) => {
    const pixel = inside[Math.floor(((i + random()) / count) * inside.length)];
    return [(((pixel % width) + random()) / width) * 2 - 1, ((Math.floor(pixel / width) + random()) / height) * 2 - 1];
  });
}
