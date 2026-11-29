"use client";

import { useEffect, useRef } from "react";

/** Mobile keyboards resize the visual viewport, but not always 100dvh (Safari). */
export function useChatViewport(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    const viewport = window.visualViewport;
    if (!active || !root || !viewport) return;
    const update = () => {
      if (viewport.scale !== 1) return; // Preserve pinch zoom accessibility.
      const editing = root.contains(document.activeElement) && document.activeElement?.matches("textarea, input");
      const keyboard = Boolean(editing && window.innerHeight - viewport.height > 150);
      root.style.setProperty("--chat-viewport-height", `${viewport.height}px`);
      root.style.setProperty("--chat-viewport-top", `${viewport.offsetTop}px`);
      root.dataset.keyboard = String(keyboard);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    root.addEventListener("focusin", update);
    root.addEventListener("focusout", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      root.removeEventListener("focusin", update);
      root.removeEventListener("focusout", update);
      root.style.removeProperty("--chat-viewport-height");
      root.style.removeProperty("--chat-viewport-top");
      delete root.dataset.keyboard;
    };
  }, [active]);
  return ref;
}
