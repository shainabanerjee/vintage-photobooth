# Vintage Photobooth

A black-and-white photobooth that runs in your browser, inspired by the old chemical photobooths found in New York City bars. It takes three photos, prints them as a single vertical strip that slides out of a slot, and lets you download the strip as an image.

Check out the deployed version here: https://vintage-photobooth-s4vq.onrender.com/

<img width="1447" height="946" alt="Screenshot 2026-12-07 at 10 15 02 PM" src="https://github.com/user-attachments/assets/ca8bad54-6e8b-449c-b650-66696148f55f" />


**Data Privacy Note:** Your photos never leave your browser. Nothing is uploaded, stored on a server, or saved anywhere unless you download it.

## Features

- Asks for webcam access and shows a live black-and-white preview
- Takes 3 photos, each with a 3-second countdown
- Waits 2 seconds between photos so you can change poses
- White flash and a camera click sound for each photo
- Flash on/off switch next to the Start button
- Prints the finished strip with a slide-out-of-the-slot animation
- Retake the whole set with one tap
- Downloads the strip as a single PNG
- Works on desktop and mobile

## Running it Locally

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
2. **Session.** Pressing **Start** runs three rounds. Each round shows the 3, 2, 1 countdown, captures a frame, flashes white (if the flash switch is on), plays the click, then pauses for 2 seconds (except after the last photo).
3. **Capture.** Each frame is drawn onto a `<canvas>`, center-cropped to a square, mirrored, then converted to black and white with grain and a vignette.
4. **Strip.** The three photos are stacked on one tall canvas with a white paper border and a date stamp, then turned into a PNG `Blob`.
5. **Print.** The camera turns off, the camera window hides, and the strip slides out of the "PHOTOS HERE" slot. Retake and Download appear once the animation ends.
6. **Retake** clears the strip, restarts the camera and immediately starts a new set. **Download** saves the PNG as `photobooth-strip-YYYYMMDD-HHMMSS.png`.

## Code decisions

**Tech Stack:** Vanilla HTML, CSS and JavaScript

- Everything happens in the browser
- Timing uses simple `async`/`await`
- Sound is generated, not loaded from a file.
- The print animation waits for itself.
- The camera turns off when it isn't needed.

## Design decisions

The look is based on the classic chemical photobooths still found in New York bars: a lit marquee sign and a slot where the strip drops out.

- **Strictly black and white.**
  The page, the cabinet, the preview and the final strip are all black, white and grays. That matches the booths, which only ever printed black-and-white strips.

- **Marquee sign.**
  "PHOTOS · 3 POSES" sits in a box ringed with light bulbs. The bulbs are two layers of CSS radial-gradient dots that blink alternately, so there are no images. The title has a soft white glow like a neon or bulb-lit sign.

- **Square photos.**
  Classic booth strips have near-square frames, so the photos are square instead of the 4:3 used by most webcams. A square also fits phone screens better than a wide frame.

- **The strip.**
  White paper, a narrow border, three frames with small gaps, and a typewriter-style date stamp, such as (`★ DEC 7, 2026 ★`). Each photo has grain and darker corners like a chemical print.

- **Printing animation.**
  The strip comes out of the slot bottom-first in jerky steps, like a roller feeding paper, while the slot label blinks "PRINTING…". At the same time the photos "develop" from washed-out to full contrast. A shadow at the mouth of the slot makes the strip look like it's coming from inside the machine.

- **Flash and click.**
  A full-screen white overlay holds at full brightness for a moment, then fades over half a second. The click plays at the same instant.
  A small switch to the right of Start turns the flash off (for example in a dark room, or for anyone sensitive to bright flashes). It's solid white with a filled bolt when on, and outlined when off, and it uses `aria-pressed` so screen readers announce its state. The click sound plays either way. The setting isn't saved, so the flash is on again after a reload. Start stays centred because the controls use a three-column grid with the switch in the right-hand column.
