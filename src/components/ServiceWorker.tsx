"use client";

import { useEffect } from "react";

/** Registrerer en minimal service worker slik at appen kan installeres som PWA. */
export function ServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}
