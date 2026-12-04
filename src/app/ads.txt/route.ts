import { adsTxtLine } from "@/lib/ads";

// Authorises the AdSense account to sell this site's ad space. Built from
// NEXT_PUBLIC_ADSENSE_CLIENT, so the publisher ID lives in one place.
export const dynamic = "force-static";

export function GET() {
  const line = adsTxtLine();
  if (!line) return new Response("Not Found", { status: 404 });
  return new Response(`${line}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
