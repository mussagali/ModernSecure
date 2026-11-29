"use client";

import { useLayoutEffect, type RefObject } from "react";

/** Keep a draft readable as it wraps, including after rotation and draft reset. */
export function useAutosizeTextarea(ref: RefObject<HTMLTextAreaElement | null>, value: string) {
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field) return;
    const resize = () => {
      const styles = getComputedStyle(field);
      const minimum = parseFloat(styles.minHeight) || 48;
      const maximum = parseFloat(styles.maxHeight) || 160;
      field.style.height = "0px";
      const height = Math.max(minimum, field.scrollHeight);
      field.style.height = `${Math.min(maximum, height)}px`;
      field.style.overflowY = height > maximum ? "auto" : "hidden";
    };
    resize();
    let width = field.clientWidth;
    const observer = new ResizeObserver(() => {
      if (field.clientWidth === width) return;
      width = field.clientWidth;
      resize();
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, [ref, value]);
}
