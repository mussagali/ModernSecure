"use client";
import { useUiText } from "./UiLanguage";
export function WorkspaceSkeleton() {
  const tr = useUiText();

  return <section className="workspace-skeleton" aria-busy="true" aria-label={tr("Загрузка раздела")}>
    <p className="visually-hidden" role="status">{tr("Загружаем данные…")}</p>
    <div className="skeleton-heading" aria-hidden="true" />
    <div className="skeleton-cards" aria-hidden="true">
      {[0, 1, 2].map(card => <div className="skeleton-card" key={card}>
        <span className="skeleton-label" /><span className="skeleton-title" />
        <span className="skeleton-copy" /><span className="skeleton-copy" />
        <span className="skeleton-action" />
      </div>)}
    </div>
  </section>;
}
