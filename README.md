# Stenna

A browser extension that writes up your calls as they happen, including calls in the Teams and Zoom desktop apps. Nothing joins the call, and the transcript is made on your own computer.

**Early test version.** It has passed tests on recordings but has not been proven on real Teams or Zoom calls yet.

## How it works

- Stenna uses the browser's own screen sharing to hear your computer's sound ("Them") and your microphone to hear you ("You").
- [Moonshine](https://github.com/moonshine-ai/moonshine), a small speech model, turns the sound into text inside the extension. English only for now.
- Text, notes and summaries are kept in the browser. Sound is never saved. The extension's own rules block it from contacting any server.
- "Summarise in ChatGPT" copies the meeting so you can paste it into your own ChatGPT account. That sends it to OpenAI.

It cannot tell the people on the call apart, only you from everyone else.

## Before you record

Tell people you are transcribing, and check your employer's rules. On a work computer, ask IT first.

## Build it

```
npm install
npm run model
npm run build
```

Then open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and pick the `ext` folder. Needs Chrome or Edge 141 or later.

## Licence

MIT. Moonshine is MIT, Manrope is under the SIL Open Font License, Transformers.js is Apache 2.0, and ONNX Runtime and docx are MIT.

## Tests

`npm test` checks the logic. The browser tests need `CHROME_BIN` set to Chrome for Testing, and two short recordings, `test/them.wav` and `test/you.wav`, of someone reading the matching `.txt` files.
