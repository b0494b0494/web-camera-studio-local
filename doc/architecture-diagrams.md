# ???????????????

## ?????????????

```mermaid
graph TB
    subgraph Browser[??????]
        subgraph UI[UI?]
            HTML[HTML + Shoelace UI]
            CSS[CSS Styles]
        end
        
        subgraph JS[JavaScript/TypeScript?]
            App[App - ??????]
            Recorder[VideoRecorder<br/>????]
            Editor[VideoEditor<br/>????]
            Storage[VideoStorage<br/>???????]
        end
        
        subgraph NativeAPI[?????API?]
            MediaRecorder[MediaRecorder API<br/>?????]
            Canvas[Canvas API<br/>?????]
            getUserMedia[getUserMedia API<br/>???????]
            getDisplayMedia[getDisplayMedia API<br/>???????]
        end
        
        subgraph WASM[WebAssembly?]
            RustProcessor[Rust Video Processor<br/>????]
        end
        
        subgraph StorageAPI[??????]
            LocalForage[LocalForage<br/>IndexedDB???]
        end
    end
    
    HTML --> App
    App --> Recorder
    App --> Editor
    App --> Storage
    Recorder --> getUserMedia
    Recorder --> getDisplayMedia
    Recorder --> MediaRecorder
    Editor --> Canvas
    Editor --> MediaRecorder
    Editor --> RustProcessor
    Storage --> LocalForage
```

## ??????: ????????

```mermaid
sequenceDiagram
    participant User as ????
    participant UI as UI?
    participant App as App
    participant Recorder as VideoRecorder
    participant MediaAPI as Media APIs
    participant Storage as VideoStorage
    participant LocalForage as LocalForage

    User->>UI: ???????????
    UI->>App: startRecording()
    App->>Recorder: start('camera' or 'screen')
    Recorder->>MediaAPI: getUserMedia() or getDisplayMedia()
    MediaAPI-->>Recorder: MediaStream
    Recorder->>MediaAPI: new MediaRecorder(stream)
    Recorder->>MediaAPI: mediaRecorder.start()
    MediaAPI-->>Recorder: ????? (chunks)
    
    User->>UI: ???????????
    UI->>App: stopRecording()
    App->>Recorder: stop()
    Recorder->>MediaAPI: mediaRecorder.stop()
    MediaAPI-->>Recorder: Blob
    Recorder-->>App: Blob
    App->>UI: ???????
    
    User->>UI: ?????????
    UI->>App: saveRecording()
    App->>Storage: saveVideo(blob, name)
    Storage->>LocalForage: setItem(key, videoData)
    LocalForage-->>Storage: ????
    Storage-->>App: ????
    App->>UI: ???????
```

## ?????: ????????

```mermaid
sequenceDiagram
    participant User as ????
    participant UI as UI?
    participant Editor as VideoEditor
    participant Canvas as Canvas API
    participant MediaRecorder as MediaRecorder API
    participant Video as Video Element

    User->>UI: ????????
    UI->>Editor: addTextOverlay() or addImageOverlay()
    Editor->>Editor: overlays?????
    Editor->>UI: ?????
    
    User->>UI: ?????????
    UI->>Editor: updateOverlayPosition() or updateOverlayTimeRange()
    Editor->>Editor: ????????
    Editor->>UI: ?????
    
    User->>UI: ?????????
    UI->>Editor: applyOverlaysToVideo()
    Editor->>Editor: applyOverlays()
    
    loop ??????? (30 FPS)
        Editor->>Video: currentTime??
        Editor->>Editor: ???????????
        Editor->>Canvas: renderOverlaysOnCanvas()
        Canvas->>Canvas: drawImage(video)
        Canvas->>Canvas: fillText/strokeText (????)
        Canvas->>Canvas: drawImage(image) (??)
        Editor->>MediaRecorder: ??????
    end
    
    Editor->>MediaRecorder: stop()
    MediaRecorder-->>Editor: Blob
    Editor->>Video: src??
    Editor->>UI: ????
```

## ?????: ?????

```mermaid
sequenceDiagram
    participant User as ????
    participant UI as UI?
    participant Editor as VideoEditor
    participant Canvas as Canvas API
    participant MediaRecorder as MediaRecorder API
    participant Video as Video Element

    User->>UI: ?????????????
    UI->>Editor: trimStart/trimEnd??
    Editor->>UI: ????????
    
    User->>UI: ????????
    UI->>Editor: previewTrim()
    Editor->>Video: currentTime = trimStart
    Editor->>Video: play()
    Video->>Video: trimEnd????
    
    User->>UI: ?????
    UI->>Editor: applyTrim()
    
    Editor->>Canvas: createElement('canvas')
    Editor->>Canvas: captureStream(30 FPS)
    Editor->>MediaRecorder: new MediaRecorder(stream)
    Editor->>MediaRecorder: start()
    
    loop ????????????
        Editor->>Video: currentTime??
        Editor->>Canvas: drawImage(video, 0, 0)
        Editor->>MediaRecorder: ??????
    end
    
    Editor->>MediaRecorder: stop()
    MediaRecorder-->>Editor: Blob (?????)
    Editor->>Video: src??
    Editor->>UI: ????
```

## ?????: ???????

```mermaid
sequenceDiagram
    participant User as ????
    participant UI as UI?
    participant Editor as VideoEditor
    participant WASM as Rust/WASM Processor
    participant Canvas as Canvas API
    participant Video as Video Element

    User->>UI: ??????????????????????
    UI->>Editor: ???????
    Editor->>Editor: ?????????????????
    
    User->>UI: ?????
    UI->>Editor: applyEdits()
    
    alt WASM????
        Editor->>WASM: loadWASMIfAvailable()
        WASM-->>Editor: WASM Module
        
        loop ???????
            Editor->>Canvas: getImageData()
            Canvas-->>Editor: ImageData (pixels)
            Editor->>WASM: process_frame(pixels, brightness, contrast, saturation)
            WASM->>WASM: ???????Rust?
            WASM-->>Editor: ???? pixels
            Editor->>Canvas: putImageData()
        end
    else WASM?????????????
        Editor->>Canvas: CSS Filter??
    end
    
    Editor->>Canvas: captureStream()
    Canvas-->>Video: srcObject??
    Editor->>UI: ???????
```

## ?????????????

```mermaid
graph LR
    subgraph Core[?????????]
        App[App<br/>??????]
        Recorder[VideoRecorder<br/>??]
        Editor[VideoEditor<br/>??]
        Storage[VideoStorage<br/>?????]
    end
    
    subgraph APIs[????API]
        MediaRecorder[MediaRecorder]
        Canvas[Canvas]
        MediaDevices[MediaDevices]
        LocalForage[LocalForage]
    end
    
    subgraph External[???????]
        WASM[Rust/WASM]
        Shoelace[Shoelace UI]
    end
    
    App --> Recorder
    App --> Editor
    App --> Storage
    
    Recorder --> MediaRecorder
    Recorder --> MediaDevices
    
    Editor --> Canvas
    Editor --> MediaRecorder
    Editor --> WASM
    
    Storage --> LocalForage
    
    App --> Shoelace
```

## ??????: ??????????

```mermaid
sequenceDiagram
    participant User as ????
    participant App as App
    participant Storage as VideoStorage
    participant LocalForage as LocalForage
    participant UI as UI?

    Note over User,UI: ?????
    User->>App: ?????????
    App->>Storage: saveVideo(blob, name)
    Storage->>Storage: ???????
    Storage->>LocalForage: setItem(key, {id, name, blob, createdAt, size})
    LocalForage-->>Storage: ????
    Storage-->>App: ??
    
    Note over User,UI: ???????
    App->>Storage: getAllVideos()
    Storage->>LocalForage: iterate()
    LocalForage-->>Storage: ??????
    Storage->>Storage: ??????????????
    Storage-->>App: ?????
    App->>UI: ???????
    
    Note over User,UI: ?????
    User->>App: ?????
    App->>Storage: deleteVideo(id)
    Storage->>LocalForage: removeItem(key)
    LocalForage-->>Storage: ????
    Storage-->>App: ??
    App->>UI: ???????
```

## ?????: ?? vs ????

```mermaid
graph TB
    subgraph Light[???? - JavaScript/Canvas]
        CSSFilter[CSS Filter<br/>???????????]
        UIManagement[UI??<br/>?????]
        ListUpdate[?????<br/>????????]
        DragHandling[??????<br/>??????]
    end
    
    subgraph Heavy[???? - Rust/WASM]
        PixelProcessing[??????<br/>?????????????]
        FrameProcessing[??????<br/>???????]
    end
    
    subgraph Native[?????API]
        CanvasAPI[Canvas API<br/>?????]
        MediaRecorderAPI[MediaRecorder API<br/>?????]
        MediaStreamAPI[MediaStream API<br/>??]
    end
    
    Light --> Native
    Heavy --> Native
    Native --> Light
```
