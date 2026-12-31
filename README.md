# Drum Kit

Seven drums, seen from above, and seven letters of coloured powder on their skins: D R U M K I T. Every hit throws the powder up. What flies off stays where it lands, so a beat leaves a picture behind.

Play it: https://krrish41.github.io/drum-kit/

![The drums after a beat, with powder all over the floor](.github/screenshot.jpg)

| Key | Sound | Letter |
|---|---|---|
| W | Tom 1 | D |
| A | Tom 2 | R |
| S | Tom 3 | U |
| D | Tom 4 | M |
| J | Snare | K |
| K | Crash | I |
| L | Kick bass | T |

The mouse and fingers work too, and the powder flies away from the place that was hit. "Play a beat" plays two bars in a loop, "Clean up" sweeps the floor.

## Run it

```bash
git clone https://github.com/Krrish41/drum-kit.git
cd drum-kit
python -m http.server 8000
```

Then open http://localhost:8000. It is plain HTML, CSS and JavaScript, nothing has to be installed. Opening `index.html` directly doesn't work, because browsers load modules only from a server.

`npm test` checks the powder with Node.js 22 or later.

## How it works

- `src/powder.js` moves the grains: they fly, fall, bounce once and find their way back into the letter. It draws nothing, so it can be tested without a browser.
- `src/picture.js` and `src/shaders.js` draw with WebGL 2 and no library. Powder that has landed goes into a picture of its own, so old hits don't have to be drawn again.
- `src/sound.js` loads the seven recordings, and nothing sounds before the first hit.
- `src/beat.js` plans the beat a moment ahead on the clock of the sound card, because a timer of the page isn't exact enough.

Without a graphics card the drums are drawn by CSS and everything can still be played. If the system asks for less motion, nothing flies: the powder lies around the hit at once.

## Credits

I built the first version in May 2025 while following Angela Yu's web development course. The idea of the keys and the recordings come from there.

The fonts are [Bowlby One](https://fonts.google.com/specimen/Bowlby+One) and [Gabarito](https://fonts.google.com/specimen/Gabarito), both under the SIL Open Font License. The license texts are in `assets/fonts/`.

## License

My code is under the [MIT License](LICENSE).
