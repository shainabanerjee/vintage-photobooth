# Vintage Photobooth

A black-and-white photobooth that runs in your browser, inspired by the old chemical photobooths found in New York City bars. It takes three photos, prints them as a single vertical strip that slides out of a slot, and lets you download the strip as an image.

**Data Privacy Note:** Your photos never leave your browser. Nothing is uploaded, stored on a server, or saved anywhere unless you download it.

## Features

- Asks for webcam access and shows a live black-and-white preview
- Takes 3 photos, each with a 3-second countdown
- Waits 2 seconds between photos so you can change poses
- White flash and a camera click sound for each photo
- Prints the finished strip with a slide-out-of-the-slot animation
- Retake the whole set with one tap
- Downloads the strip as a single PNG
- Works on desktop and mobile

## Running it

You need [Node.js](https://nodejs.org) (any recent version). There's nothing to install.

```bash
node server.js
```

Then open **http://localhost:8000** in Chrome, Safari, Firefox or Edge and allow camera access.

To use a different port:

```bash
PORT=3000 node server.js
```

## Files

| File         | What it does                                                                                                      |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| `index.html` | Page structure: marquee sign, camera window, start button, delivery slot, strip and buttons                       |
| `style.css`  | All visual design: the booth cabinet, chrome trim, marquee bulbs, flash and print animations                      |
| `app.js`     | All behaviour: camera, countdown, capture, black-and-white processing, sound, strip building, retake and download |
| `server.js`  | A tiny local file server with no dependencies                                                                     |

## How it works

1. **Camera.** On load, `app.js` asks for the front camera with `getUserMedia` and plays it in a `<video>` element. If access is blocked, no camera is found or another app is using it, a clear message and a "Try camera again" button appears.
2. **Session.** Pressing **Start** runs three rounds. Each round shows the 3, 2, 1 countdown, captures a frame, flashes white, plays the click, then pauses for 2 seconds (except after the last photo).
3. **Capture.** Each frame is drawn onto a `<canvas>`, center-cropped to a square, mirrored, then converted to black and white with grain and a vignette.
4. **Strip.** The three photos are stacked on one tall canvas with a white paper border and a date stamp, then turned into a PNG `Blob`.
5. **Print.** The camera turns off, the camera window hides, and the strip slides out of the "PHOTOS HERE" slot. Retake and Download appear once the animation ends.
6. **Retake** clears the strip, restarts the camera and immediately starts a new set. **Download** saves the PNG as `photobooth-strip-YYYYMMDD-HHMMSS.png`.

## Code decisions

**Tech Stack:** Vanilla HTML, CSS and JavaScript, with no framework and no build step.

**Everything happens in the browser.**
Photos exist only as canvases and a `Blob` in page memory. The strip is shown and downloaded through a temporary `blob:` URL created with `URL.createObjectURL`, which never touches the network. There are no `fetch` calls, no `localStorage` and no analytics. Old blob URLs are revoked on retake so memory is freed.

**What you see is what you get.**
The preview uses CSS `object-fit: cover` on a square box and mirrors the video, and the capture code uses the same square center-crop and the same mirroring. The framing and orientation of the saved photo match the preview exactly, whether the camera feed is landscape (laptop) or portrait (phone).

**Black and white done by hand, pixel by pixel.**
Canvas has a `ctx.filter` property, but older Safari versions don't support it. Instead, `applyBlackAndWhite` reads the pixels and converts each one to grayscale using standard luminance weights (0.299 R, 0.587 G, 0.114 B). It boosts the contrast, adds random grain, then draws a radial-gradient vignette on top. The live preview gets a similar look with CSS `filter: grayscale(1) contrast(1.25)`.

**Sound is generated, not loaded from a file.**
The camera click is built with the Web Audio API. It's two very short bursts of noise (shutter open, shutter close, about 45 ms apart) that fade out in a few milliseconds, passed through a high-pass filter so it's crisp rather than thumpy. This avoids shipping an audio file. Phones only allow sound after a tap, so the audio is unlocked inside the Start and Retake click handlers. The click is the only sound in the app; the countdown is silent.

**Timing uses simple `async`/`await`.**
The session is a plain loop: `await countdown()`, capture, `await sleep(2000)`. It reads top to bottom like the steps in the spec. A `running` flag and a disabled Start button stop a double tap from starting two sessions at once.

**The print animation waits for itself.**
`printStrip()` returns a promise that resolves when the CSS `develop` animation ends, and only then shows Retake and Download. A fallback timer reveals the buttons anyway if `animationend` never fires, for example in a background tab.

**The camera turns off when it isn't needed.**
The stream is stopped while you're viewing the strip and when you leave the page (`pagehide`), so the camera light doesn't stay on. It restarts on retake, or when you come back to the page with the browser's back button.

**All the numbers are settings at the top of `app.js`.**
The photo count, countdown length, pause, photo size and strip spacing are constants you can change in one place.

## Design decisions

The look is based on the classic chemical photobooths still found in New York bars: a lit marquee sign and a slot where the strip drops out.

**Strictly black and white.**
The page, the cabinet, the preview and the final strip are all black, white and grays. That matches the booths, which only ever printed black-and-white strips.

**Marquee sign.**
"PHOTOS · 3 POSES" sits in a box ringed with light bulbs. The bulbs are two layers of CSS radial-gradient dots that blink alternately, so there are no images. The title has a soft white glow like a neon or bulb-lit sign.

**Cabinet and chrome.**
The body is matte black with fine vertical ribbing. Chrome is imitated with a light-dark-light-dark gradient, used on the camera window frame, the slot plate and the round push button. **Start** is a big round chrome button designed to mimic the coin-operated controls.

**Square photos.**
Classic booth strips have near-square frames, so the photos are square instead of the 4:3 used by most webcams. A square also fits phone screens better than a wide frame.

**The strip.**
White paper, a narrow border, three frames with small gaps, and a typewriter-style date stamp, such as (`★ DEC 7, 2026 ★`). Each photo has grain and darker corners like a chemical print.

**Printing animation.**
The strip comes out of the slot bottom-first in jerky steps, like a roller feeding paper, while the slot label blinks "PRINTING…". At the same time the photos "develop" from washed-out to full contrast. A shadow at the mouth of the slot makes the strip look like it's coming from inside the machine.

**Flash and click.**
A full-screen white overlay holds at full brightness for a moment, then fades over half a second. The click plays at the same instant.

**Typography.**
The marquee and buttons use Futura (or Century Gothic or Avenir as fallbacks) for an Art Deco feel. Status messages and plates use American Typewriter (or Courier), like stamped instruction plates. Only fonts already on the device are used, so nothing is downloaded.

**Mobile first.**
The layout is a single column, at most 460 px wide. The strip width scales with screen height so the whole strip fits on screen, buttons are at least 48 px tall for easy tapping, and notched phones get safe-area padding.

**Accessibility.**
The countdown and status messages are announced to screen readers through `aria-live` regions. Buttons are real `<button>` elements. If your device is set to reduce motion, the bulbs stop blinking and the strip appears with only a short fade instead of sliding.
