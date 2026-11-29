"use client";

import { useUiText } from "./UiLanguage";

import { useFormStatus } from "react-dom";

export function SubmitButton({ children, pendingText = "Сохраняем…" }: { children: React.ReactNode; pendingText?: string }) {
  const tr = useUiText();
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending}>{pending ? tr(pendingText) : typeof children === "string" ? tr(children) : children}</button>;
}
