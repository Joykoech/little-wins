/// <reference types="vite/client" />

// Settings the frontend reads at build time (set them in .env or the host's dashboard).
// Declaring them lets code use `import.meta.env.VITE_API_URL`, the exact form the
// build replaces with the real value; `import.meta.env["VITE_API_URL"]` is NOT replaced.
interface ImportMetaEnv {
  /** Where the deployed backend lives, e.g. https://little-wins-api.onrender.com */
  readonly VITE_API_URL?: string;
}
