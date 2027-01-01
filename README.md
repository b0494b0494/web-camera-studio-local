# Web Camera Studio Local

A web application for video recording and editing in the browser, built with TypeScript and Rust/WASM.

## Technology Stack

- **Frontend**: TypeScript + HTML5
- **Video Recording**: MediaRecorder API
- **Video Processing**: Canvas + MediaRecorder (the Rust/WASM crate is not wired into the app yet)
- **AI Editor**: edit by instruction with a local Ollama model (free, nothing leaves your machine), see [doc/agentic-harness.md](doc/agentic-harness.md)
- **Storage**: IndexedDB
- **Build**: Vite + wasm-pack

## Prerequisites

- Docker and Docker Compose
- (For local development without Docker) Node.js 24+ (Rust and wasm-pack only for the optional WASM crate)

## Quick Start

### Using Docker (Recommended)

```bash
# Development mode with hot reload
docker-compose --profile dev up

# Production build
docker-compose up --build
```

Access the application:
- Development: http://localhost:3000
- Production: http://localhost:8080

### Local Development (without Docker)

```bash
# Install dependencies
npm install

# Start the AI editor relay (optional, separate terminal)
npm run agent

# Start development server
npm run dev
```

## Project Structure

```
web-camera-studio-local/
??? src/                    # TypeScript source
?   ??? js/                 # JavaScript modules
?   ??? css/                # Stylesheets
?   ??? index.html          # Main HTML
??? wasm-video-processor/    # Rust/WASM module
?   ??? src/
?   ?   ??? lib.rs          # Rust code
?   ??? Cargo.toml
??? Dockerfile              # Production build
??? Dockerfile.dev          # Development build
??? docker-compose.yml      # Docker services
??? package.json

```

## Development

### Build WASM Module

```bash
npm run wasm:build      # Release build
npm run wasm:dev        # Development build
```

### TypeScript Compilation

```bash
npm run build           # Production build
npm run check           # Type check only
npm run verify          # Types, tests, evals, build, dependency audit
```

### Full Build

```bash
npm run build:all       # Build WASM + TypeScript
```

## License

MIT License
