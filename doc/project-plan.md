# Web Camera Studio - Project Plan

## Project Overview

A web application that allows video recording and editing in the browser

## Technology Stack Selection (Prioritizing Lightweight)

### Frontend
- **HTML5 + Vanilla JavaScript**: No framework, minimal dependencies
- **Reason**: Most lightweight, can directly use necessary APIs (MediaRecorder, Canvas API)

### Backend
- **None (Client-side only)**: Everything runs in the browser
- **Reason**: Video processing can be handled by browser standard APIs, no server needed, lightweight

### Video Recording
- **MediaRecorder API**: Browser standard API (no additional libraries required)
- **License**: Standard API (no license issues)

### Video Editing
- **Canvas API**: For frame processing
- **WebCodecs API**: Video encoding/decoding (Chrome/Edge support)
- **ffmpeg.wasm**: If needed (MIT License)
- **Reason**: Prioritize browser standard APIs, minimal external libraries

## Architecture

```
┌─────────────────────────────────────┐
│         Browser (Client)            │
│  ┌───────────────────────────────┐  │
│  │   UI Layer (HTML/CSS/JS)      │  │
│  │   - Record start/stop button  │  │
│  │   - Preview display           │  │
│  │   - Editing tools             │  │
│  └───────────────────────────────┘  │
│  ┌───────────────────────────────┐  │
│  │   Media Layer                  │  │
│  │   - MediaRecorder API          │  │
│  │   - getUserMedia API           │  │
│  └───────────────────────────────┘  │
│  ┌───────────────────────────────┐  │
│  │   Processing Layer             │  │
│  │   - Canvas API (editing)       │  │
│  │   - WebCodecs API (processing)│  │
│  └───────────────────────────────┘  │
│  ┌───────────────────────────────┐  │
│  │   Storage Layer                │  │
│  │   - IndexedDB (temporary save)│  │
│  │   - Blob (download)           │  │
│  └───────────────────────────────┘  │
└─────────────────────────────────────┘
```

## License Policy

### Permissible Licenses
- MIT License ✅
- Apache 2.0 ✅
- BSD 2-Clause/3-Clause ✅
- ISC ✅
- Browser standard APIs (no license required) ✅

### Prohibited Licenses
- GPL v2/v3 (copyleft)
- AGPL (copyleft)
- Proprietary licenses

### Dependency Check
- License verification required before adding packages
- Consider introducing automatic checking tools in `package.json`

## Feature Requirements

### Phase 1: Basic Recording Features
1. Camera/microphone access
2. Start/stop recording
3. Recording preview display
4. Download recorded video

### Phase 2: Basic Editing Features
1. Trimming (start/end time specification)
2. Speed adjustment (playback speed change)
3. Filter application (brightness, contrast, saturation)
4. Text overlay

### Phase 3: Advanced Editing (Future)
1. Multiple clip merging
2. Audio adjustment
3. Transition effects

## Project Structure

```
web-camera-studio-local/
├── doc/                    # Documentation (Markdown files)
│   └── project-plan.md
├── src/
│   ├── index.html          # Main HTML
│   ├── css/
│   │   └── style.css       # Styles
│   ├── js/
│   │   ├── main.js         # Entry point
│   │   ├── recorder.js     # Recording functionality
│   │   ├── editor.js       # Editing functionality
│   │   └── utils.js        # Utilities
│   └── assets/             # Static files
├── .cursorrules            # Cursor configuration
├── package.json            # Dependency management (minimal)
├── README.md               # Project description
└── LICENSE                 # Project license (MIT recommended)
```

## Implementation Order

1. **Environment Setup**
   - Create package.json
   - Development server configuration (if needed)

2. **Basic UI Creation**
   - HTML structure
   - CSS styling

3. **Recording Feature Implementation**
   - Camera access
   - MediaRecorder implementation
   - Preview display

4. **Editing Feature Implementation**
   - Processing with Canvas API
   - Basic editing tools

5. **Testing & Optimization**

## License Check Methods

### npm Package License Verification
```bash
npm info <package-name> license
```

### Batch Verification (using license-checker - MIT License)
```bash
npx license-checker --onlyAllow "MIT;Apache-2.0;BSD-2-Clause;BSD-3-Clause;ISC"
```

## Security Considerations

1. **HTTPS Required**: Camera/microphone access only in HTTPS environment
2. **Permission Management**: Camera access only with explicit user permission
3. **Data Protection**: Recorded data stored only on client side
4. **CSP Configuration**: Appropriate restrictions with Content Security Policy

## Browser Compatibility

- Chrome/Edge: Full feature support (including WebCodecs)
- Firefox: Basic features (MediaRecorder support)
- Safari: Basic features (MediaRecorder support)

## Next Steps

1. Create package.json
2. Create project structure
3. Setup basic HTML/CSS/JS
4. Start implementing recording feature
