"use client";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
type Suggestion = { id: string; label: string; href: string };
export function SearchBox({
  initial = "",
  suggest,
  context = {},
}: {
  initial?: string;
  context?: Record<string, string>;
  suggest: (q: string) => Promise<Suggestion[]>;
}) {
  const t = useTranslations(),
    id = useId();
  const [query, setQuery] = useState(initial),
    [items, setItems] = useState<Suggestion[]>([]);
  useEffect(() => {
    let live = true;
    if (query.trim().length < 2) return;
    const timer = setTimeout(() => {
      void suggest(query)
        .then((rows) => {
          if (live) setItems(rows);
        })
        .catch(() => {
          if (live) setItems([]);
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, suggest]);
  return (
    <div className="dis-search-wrap">
      <form action="/search" className="dis-search" role="search">
        {Object.entries(context)
          .filter(([key]) => key !== "q" && key !== "page")
          .map(([key, value]) => (
            <input key={key} type="hidden" name={key} value={value} />
          ))}
        <label className="gw-sr-only" htmlFor={id}>
          {t("discover.search.placeholder")}
        </label>
        <input
          id={id}
          type="search"
          name="q"
          value={query}
          maxLength={120}
          onChange={(e) => {
            setQuery(e.target.value);
            setItems([]);
          }}
          autoComplete="off"
          placeholder={t("discover.search.placeholder")}
        />
        <button className="gw-button" data-tone="primary" type="submit">
          {t("discover.filters.apply")}
        </button>
      </form>
      {items.length > 0 && (
        <ul className="dis-suggestions">
          {items.map((x) => (
            <li key={x.id}>
              <a href={x.href}>{x.label}</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
