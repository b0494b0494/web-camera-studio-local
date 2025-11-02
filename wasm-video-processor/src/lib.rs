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

    /// ????: ???????????Rust???????
    /// ??????????Rust???????????
    #[wasm_bindgen]
    pub fn process_frame(&self, pixels: &mut [u8], brightness: f32, contrast: f32, saturation: f32) {
        // ???????Rust????
        // ???JavaScript??????Rust/WASM????
        
        let brightness_factor = brightness / 100.0;
        let contrast_factor = (contrast / 100.0) + 1.0;
        let saturation_factor = (saturation / 100.0) + 1.0;
        
        // RGBA?????????????
        for pixel in pixels.chunks_exact_mut(4) {
            let r = pixel[0] as f32;
            let g = pixel[1] as f32;
            let b = pixel[2] as f32;
            let a = pixel[3] as u8; // Alpha??????
            
            // Brightness????????
            let mut r = (r + brightness_factor * 255.0).clamp(0.0, 255.0);
            let mut g = (g + brightness_factor * 255.0).clamp(0.0, 255.0);
            let mut b = (b + brightness_factor * 255.0).clamp(0.0, 255.0);
            
            // Contrast????????
            r = ((r - 128.0) * contrast_factor + 128.0).clamp(0.0, 255.0);
            g = ((g - 128.0) * contrast_factor + 128.0).clamp(0.0, 255.0);
            b = ((b - 128.0) * contrast_factor + 128.0).clamp(0.0, 255.0);
            
            // Saturation??????? - ?????????????
            let gray = 0.299 * r + 0.587 * g + 0.114 * b; // ????
            r = (gray + (r - gray) * saturation_factor).clamp(0.0, 255.0);
            g = (gray + (g - gray) * saturation_factor).clamp(0.0, 255.0);
            b = (gray + (b - gray) * saturation_factor).clamp(0.0, 255.0);
            
            // ???????
            pixel[0] = r as u8;
            pixel[1] = g as u8;
            pixel[2] = b as u8;
            pixel[3] = a;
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
