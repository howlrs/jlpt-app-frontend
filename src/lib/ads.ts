// Google AdSense. Both values come from .env.local at build time; while either is missing
// (or malformed) no ad, ads.txt or purchase offer is shown anywhere.
export const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim() ?? "";
export const ADSENSE_SLOT = process.env.NEXT_PUBLIC_ADSENSE_SLOT?.trim() ?? "";
export const ADS_ENABLED = /^ca-pub-\d+$/.test(ADSENSE_CLIENT) && /^\d+$/.test(ADSENSE_SLOT);

/** The line Google expects in /ads.txt, or null when ads are not configured. */
export function adsTxtLine(): string | null {
  if (!ADS_ENABLED) return null;
  return `google.com, ${ADSENSE_CLIENT.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0`;
}

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

const LOADER_ID = "adsbygoogle-loader";

/** Adds the AdSense script once, the first time a slot is shown. Ad-free visitors never load it. */
export function loadAdSense(): void {
  if (!ADS_ENABLED || document.getElementById(LOADER_ID)) return;
  const script = document.createElement("script");
  script.id = LOADER_ID;
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
  // Blocked by an ad blocker: no slot will ever be filled, so drop the empty boxes (globals.css).
  script.onerror = () => {
    document.documentElement.dataset.adsBlocked = "true";
  };
  document.head.appendChild(script);
}
