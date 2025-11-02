# Multi-stage build for TypeScript + Rust/WASM project

# Stage 1: Rust/WASM build environment
FROM rust:1.75 as rust-build

# Install wasm-pack
RUN curl https://rustwasm.github.io/wasm-pack/installer/init.sh -sSf | sh

WORKDIR /app

# Copy Rust project files
COPY wasm-video-processor/Cargo.toml ./wasm-video-processor/
COPY wasm-video-processor/src/ ./wasm-video-processor/src/

# Build Rust to WASM
WORKDIR /app/wasm-video-processor
RUN wasm-pack build --target web --release

# Stage 2: TypeScript build environment
FROM node:20-alpine as ts-build

WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm ci

# Copy source files
COPY src/ ./src/
# Note: WASM package will be built in rust-build stage and copied later

# Build TypeScript
RUN npm run build

# Stage 3: Production server
FROM nginx:alpine

# Copy built files
COPY --from=ts-build /app/dist /usr/share/nginx/html
# Copy WASM files if they exist
COPY --from=rust-build /app/wasm-video-processor/pkg/ /usr/share/nginx/html/wasm/

# Copy nginx config
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
