# Code Compass Voice Lab

Standalone MVP for reading a codebase as a zoomable architecture map with a Gemini Live guide.

## What is in this first pass

- A static, demo-ready code tree that expands from architecture groups into function and runtime blocks as you zoom.
- A public GitHub repository importer that reads its source tree and extracts supported TypeScript, JavaScript, JSX, and Python functions, classes, and components into draggable map nodes.
- A focused-block inspector with source location and a plain-language description.
- Gemini Live voice and typed conversation aware of the selected map block.
- The full 16 kHz microphone / 24 kHz playback pipeline, camera frames, transcriptions, interruptions, and reconnect-with-resumption flow.
- A single action registry that lets Compass focus a code block, inspect the selected source, or apply an exact replacement to the in-memory Code Compass draft.
- On-demand screen capture with `html2canvas-pro`, plus image, sound-effect, and music generation. Generated audio uses a normal browser `Audio` element, separate from Gemini's 24 kHz voice output.

Draft edits are deliberately local to Code Compass: they never write back to GitHub or to a file on disk. Private GitHub repositories are not supported yet.

## Run

```powershell
cd code-compass-voice-lab
npm install
Copy-Item .env.example .env
npm run dev
```

Set `VITE_WORKSHOP_API_KEY` in `.env` to the workshop-server key. This local file is ignored by Git.
