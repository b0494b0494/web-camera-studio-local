# Web Camera Studio Local

Record and edit video in the browser. Editing can be done by hand or by describing the change in plain language to an AI editor that runs on a local model.

Video and audio stay on your machine. No paid API is used.

## Features

- Camera and screen recording (MediaRecorder API)
- Manual editing: trimming, color adjustments, text overlay
- AI editor: an instruction becomes an edit plan, which is validated, reviewed by a second agent, and exported only after you approve it
- Local storage of recordings (IndexedDB)

## Requirements

- Node.js 24 or later, or Docker with Docker Compose
- For the AI editor: [Ollama](https://ollama.com) and the `qwen3:8b` model (about 5 GB)
- Rust and wasm-pack only for the optional WASM crate

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:3000.

### AI editor (optional)

Start Ollama and download the model. You can install Ollama natively, or run its official container:

```bash
docker run -d --name wcs-ollama -p 127.0.0.1:11434:11434 -v wcs-ollama:/root/.ollama ollama/ollama
```

```bash
docker exec wcs-ollama ollama pull qwen3:8b
```

Then start the relay in a separate terminal:

```bash
npm run agent
```

The "AI Editor" panel appears after you stop a recording.

Settings are read from environment variables:

| Variable | Default | Purpose |
|---|---|---|
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Where Ollama listens |
| `OLLAMA_MODEL` | `qwen3:8b` | Model to use |
| `OLLAMA_THINK` | on | Set to `0` to skip thinking (less accurate in our runs) |
| `OLLAMA_NUM_CTX` | `16384` | Context window in tokens |
| `OLLAMA_TIMEOUT_MS` | `600000` | Time limit for one model request |

Docker on macOS cannot use the GPU. On an 8 GB Mac, even `qwen3:4b` in the container was too slow to use, so prefer a native install there.

### Docker

```bash
# Production build: http://localhost:8080
docker compose up --build

# Development with hot reload: http://localhost:3000
docker compose --profile dev up
```

## Checks and evals

| Command | What it does |
|---|---|
| `npm run check` | Type check |
| `npm run test:run` | Unit and architecture tests |
| `npm run gate` | Dependency policy, types, tests, scripted evals, build, dependency audit (`-- --browser` adds the headless Chrome check) |
| `npm run eval` | Evals with scripted replies (checks the harness, not a model) |
| `npm run eval -- --provider ollama` | Planner evals on the local model |
| `npm run eval:reviewer -- --provider ollama` | Reviewer evals on the local model |
| `npm run eval:loop` | One iteration of the bounded fix-and-measure loop |

Real-model evals take a long time on CPU only.

## Project structure

```
src/
  domain/    edit plan and validation
  agent/     agent loop, prompts, tool definitions
  media/     recording and rendering
  storage/   IndexedDB
  ui/        screens
server/      relay to Ollama
evals/       cases, graders, runner
tests/       unit and architecture tests
scripts/     gate, hooks, eval loop
harness/     reviewer agents and commands for Claude Code
openspec/    specifications
doc/         design documents
wasm-video-processor/   Rust/WASM crate (not used by the app yet)
```

## Documentation

Written in Japanese.

- [Architecture](doc/architecture.md)
- [AI editor and development harness](doc/agentic-harness.md)
- [Eval design](doc/eval-design.md)

## Known limitations

- Export records the video in real time. Keep the tab visible, or the export is cancelled.
- The AI editor cannot remove a middle section, generate subtitles, or add music.
- Real-model accuracy has not been measured yet.

## License

MIT License
