const SOUNDS = {
    w: "tom-1",
    a: "tom-2",
    s: "tom-3",
    d: "tom-4",
    j: "snare",
    k: "crash",
    l: "kick-bass",
};

function hitDrum(key) {
    const drum = document.querySelector(`.${key}`);
    // A new player for each hit, so that fast hits overlap.
    new Audio(`./sounds/${SOUNDS[key]}.mp3`).play();
    drum.classList.add("pressed");
    setTimeout(() => drum.classList.remove("pressed"), 100);
}

for (const drum of document.querySelectorAll(".drum")) {
    drum.addEventListener("click", () => hitDrum(drum.textContent));
}

document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
    if (Object.hasOwn(SOUNDS, key) && !event.repeat && !isShortcut) {
        hitDrum(key);
    }
});