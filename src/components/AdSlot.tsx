"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { useAuth } from "./AuthProvider";
import { ADSENSE_CLIENT, ADSENSE_SLOT, ADS_ENABLED, loadAdSense } from "@/lib/ads";

/**
 * One responsive display ad with a "remove ads" link. Shown only between rounds and below
 * content, never next to the answer buttons. Renders nothing for ad-free learners, during the
 * server render, or while AdSense is not configured. Waits for the server to say who is signed in,
 * so a buyer on a device that has not yet remembered the purchase never loads AdSense.
 */
export default function AdSlot({ className = "" }: { className?: string }) {
  const { resolved, adFree } = useAuth();
  const show = ADS_ENABLED && resolved && !adFree;
  const requested = useRef(false);

  useEffect(() => {
    // Hidden and shown again (bought or signed out in another tab): the new <ins> needs its own request.
    if (!show) {
      requested.current = false;
      return;
    }
    if (requested.current) return;
    requested.current = true;
    loadAdSense();
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // Blocked or failed: the slot hides itself once AdSense marks it unfilled.
    }
  }, [show]);

  if (!show) return null;

  return (
    <aside aria-label="広告" className={`ad-slot w-full ${className}`}>
      <div className="mb-1 flex items-center justify-between text-xs text-ink-soft">
        <span>広告</span>
        <Link href="/ad-free" className="font-bold underline-offset-4 hover:underline">
          広告を消す
        </Link>
      </div>
      <ins
        className="adsbygoogle block min-h-[100px] overflow-hidden rounded-2xl"
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={ADSENSE_SLOT}
        data-ad-format="auto"
        data-full-width-responsive="true"
        {...(process.env.NODE_ENV === "production" ? {} : { "data-adtest": "on" })}
      />
    </aside>
  );
}
