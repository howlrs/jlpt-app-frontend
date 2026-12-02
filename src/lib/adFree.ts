// Whether this browser belongs to someone who bought "no ads".
//
// The purchase itself is recorded on the account (the server's entitlements). This flag only
// remembers it on the device, so ads stay off after the 24-hour sign-in expires instead of
// returning every day. It is set when the server says the signed-in account is ad-free, and
// cleared when a different account signs in or the learner signs out. Hiding ads can always be
// done with a blocker anyway, so a flag the visitor could set by hand gives nothing away.
export const AD_FREE_KEY = "jlpt:ad-free";

const listeners = new Set<() => void>();

export function subscribeAdFree(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function readAdFree(): boolean {
  try {
    return window.localStorage.getItem(AD_FREE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeAdFree(adFree: boolean): void {
  try {
    if (adFree) window.localStorage.setItem(AD_FREE_KEY, "1");
    else window.localStorage.removeItem(AD_FREE_KEY);
  } catch {
    // Private mode or a full store: ads then follow the sign-in alone.
  }
  // The storage event only reaches other tabs; tell this one too.
  listeners.forEach((listener) => listener());
}
