"use client";
import type { ReactNode } from "react";
import { SaveDataContext } from "./useSaveData";
export function SaveDataProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return <SaveDataContext value={enabled}>{children}</SaveDataContext>;
}
