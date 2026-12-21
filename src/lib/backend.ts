// The one place that names the backend. next.config.ts (rewrites), the server-side
// API client and the pages all read it from here. deploy.sh writes the same value to
// .env.local, so a changed backend only needs NEXT_PUBLIC_API_URL.
export const DEFAULT_BACKEND_URL = "https://backend-652691189545.asia-northeast1.run.app";

export const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || DEFAULT_BACKEND_URL;
