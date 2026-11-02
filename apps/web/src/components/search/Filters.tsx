"use client";
import { useEffect, useRef, type ReactNode } from "react";
export function Filters({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const media = matchMedia("(min-width: 761px)");
    const change = () => {
      if (ref.current) ref.current.open = media.matches;
    };
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return (
    <details className="dis-filters" ref={ref}>
      <summary>{label}</summary>
      {children}
    </details>
  );
}
