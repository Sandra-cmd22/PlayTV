/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_TMDB_API_KEY?: string;
  readonly VITE_TMDB_LANGUAGE?: string;
  /** `web` (padrão) ou `tizen` — ativa bridge de controle remoto Samsung */
  readonly VITE_PLATFORM?: string;
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_FIREBASE_MEASUREMENT_ID?: string;
  /** URL do Worker Cloudflare, ex. https://playtv-media-proxy.SEU_SUBDOMINIO.workers.dev */
  readonly VITE_DRIVE_PROXY_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}