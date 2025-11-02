use wasm_bindgen::prelude::*;

// Import JavaScript console for logging
#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console)]
    fn log(s: &str);
}

// Macro to log to console
macro_rules! console_log {
    ($($t:tt)*) => (log(&format_args!($($t)*).to_string()))
}

#[wasm_bindgen]
pub struct VideoProcessor {
    width: u32,
    height: u32,
}

#[wasm_bindgen]
impl VideoProcessor {
    #[wasm_bindgen(constructor)]
    pub fn new(width: u32, height: u32) -> VideoProcessor {
        console_log!("VideoProcessor initialized: {}x{}", width, height);
        VideoProcessor { width, height }
    }

    /// Process video frame data
    /// Takes RGBA pixel data and applies processing
    #[wasm_bindgen]
    pub fn process_frame(&self, pixels: &mut [u8]) {
        // Example: Simple brightness adjustment
        // This is a placeholder - actual video processing will be implemented
        for pixel in pixels.chunks_exact_mut(4) {
            // RGBA format
            let r = pixel[0] as u32;
            let g = pixel[1] as u32;
            let b = pixel[2] as u32;
            let a = pixel[3] as u32;

            // Keep alpha, process RGB (placeholder)
            pixel[0] = r.min(255) as u8;
            pixel[1] = g.min(255) as u8;
            pixel[2] = b.min(255) as u8;
            pixel[3] = a as u8;
        }
    }

    /// Get processor dimensions
    #[wasm_bindgen]
    pub fn get_dimensions(&self) -> Vec<u32> {
        vec![self.width, self.height]
    }
}

#[wasm_bindgen]
pub fn greet(name: &str) -> String {
    format!("Hello, {}! Video processor ready.", name)
}
