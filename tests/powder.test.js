import { test } from "node:test";
import assert from "node:assert/strict";
import { createPowder, dropDust, fillLetter } from "../src/powder.js";

const drum = { x: 200, y: 200, r: 100 };
const other = { x: 500, y: 200, r: 100 };

// A generator with a seed, so that every run throws the powder the same way.
function seeded(seed = 1) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function letter() {
  return Array.from({ length: 100 }, (_, i) => [((i % 10) - 4.5) / 12, (Math.floor(i / 10) - 4.5) / 12]);
}

function run(powder, seconds, from = 0) {
  const landed = [];
  for (let time = 0; time < seconds; time += 1 / 60) landed.push(...powder.step(1 / 60, from + time));
  return landed;
}

const isAtHome = (grain) => grain.x === grain.home.x && grain.y === grain.home.y && grain.z === 0;

test("poured powder ends in its letters", () => {
  const powder = createPowder(seeded());
  powder.setLetters([drum, other], [letter(), letter()]);
  powder.pour();
  assert.ok(powder.grains.every((grain) => grain.z > 300));
  run(powder, 6);
  assert.ok(powder.isStill);
  assert.ok(powder.grains.every(isAtHome));
});

test("a hit scatters its own letter and no other, and the letter comes back", () => {
  const powder = createPowder(seeded());
  powder.setLetters([drum, other], [letter(), letter()]);
  powder.hit(0, drum, 190, 200, 1, 50, 0);
  run(powder, 0.25);
  const away = powder.grains.filter((grain) => Math.hypot(grain.x - grain.home.x, grain.y - grain.home.y) > 5);
  assert.ok(away.length > 60, `${away.length} grains have moved`);
  assert.ok(powder.grains.filter((grain) => grain.drum === 1).every(isAtHome));
  run(powder, 5, 0.25);
  assert.ok(powder.isStill);
});

test("every speck of dust lands once", () => {
  const powder = createPowder(seeded());
  powder.setLetters([drum], [letter()]);
  powder.hit(0, drum, 200, 200, 1, 300, 0);
  assert.equal(run(powder, 5).length, 300);
  assert.equal(powder.dust.length, 0);
});

test("a kick somewhere else makes the grains hop, but they stay in place", () => {
  const powder = createPowder(seeded());
  powder.setLetters([drum], [letter()]);
  powder.hit(0, drum, 200, 200, 0.18, 0, 0);
  run(powder, 0.08);
  assert.ok(powder.grains.some((grain) => grain.z > 0));
  assert.ok(powder.grains.every((grain) => grain.x === grain.home.x && grain.y === grain.home.y));
});

test("a letter that is hit again and again still comes back", () => {
  const powder = createPowder(seeded());
  powder.setLetters([drum], [letter()]);
  for (let i = 0; i < 40; i += 1) {
    powder.hit(0, drum, 150 + i, 220, 1.15, 20, i / 10);
    run(powder, 0.1, i / 10);
  }
  run(powder, 6, 4);
  assert.ok(powder.isStill);
  assert.ok(powder.grains.every(isAtHome));
});

test("grains lie only on the dark pixels of a letter", () => {
  const data = new Uint8ClampedArray(10 * 10 * 4);
  for (let y = 0; y < 10; y += 1) {
    for (let x = 5; x < 10; x += 1) data[(y * 10 + x) * 4 + 3] = 255;
  }
  const places = fillLetter({ data, width: 10, height: 10 }, 400, seeded());
  assert.equal(places.length, 200);
  assert.ok(places.every(([x, y]) => x >= 0 && x <= 1 && y >= -1 && y <= 1));
  assert.deepEqual(fillLetter({ data: new Uint8ClampedArray(400), width: 10, height: 10 }, 400), []);
});

test("without motion the dust lies around the hit at once", () => {
  const dust = dropDust(0, drum, 200, 200, 80, seeded());
  assert.equal(dust.length, 80);
  assert.ok(dust.every((speck) => Math.hypot(speck.x - 200, speck.y - 200) <= 270));
});
