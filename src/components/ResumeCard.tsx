"use client";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { LAST_PLAYED_KEY, LastPlayed, levelBySlug, shortCategoryName } from "@/lib/levels";
import { PlayIcon } from "./icons";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readLastPlayed(): string | null {
  try {
    return window.localStorage.getItem(LAST_PLAYED_KEY);
  } catch {
    return null;
  }
}

/** A one-tap way back into the level (and category) the learner played last. */
export default function ResumeCard() {
  const stored = useSyncExternalStore(subscribe, readLastPlayed, () => null);
  if (!stored) return null;

  let last: LastPlayed;
  try {
    last = JSON.parse(stored);
  } catch {
    return null;
  }
  const level = levelBySlug(last.level);
  if (!level) return null;

  const href = last.categoryId ? `/${level.slug}/quiz?category=${last.categoryId}` : `/${level.slug}/quiz`;
  const what = last.categoryName ? shortCategoryName(last.categoryName) : "ランダム";

  return (
    <Link
      href={href}
      className="btn-pop mb-8 w-full justify-between bg-card px-5 py-4 text-left animate-pop-in"
    >
      <span>
        <span className="block text-sm font-normal text-ink-soft">つづきから</span>
        <span className="font-display text-lg">
          {level.name} {what}で10問
        </span>
      </span>
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-ink text-xl ${level.fill}`}>
        <PlayIcon />
      </span>
    </Link>
  );
}
