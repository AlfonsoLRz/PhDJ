import { defineConfig } from "vite"

// The dashboard runs on an old iPad. Vite's default target starts at Safari 16.4.
export default defineConfig({ build: { target: "safari13.1", cssTarget: "safari13.1" } })
