"use client";
import { useSyncExternalStore } from "react";
type Network = EventTarget & { saveData?: boolean };
const connection = () =>
  (navigator as Navigator & { connection?: Network }).connection;
const subscribe = (callback: () => void) => {
  const c = connection();
  c?.addEventListener("change", callback);
  return () => c?.removeEventListener("change", callback);
};
export function useSaveData(serverSaveData = false) {
  return useSyncExternalStore(
    subscribe,
    () => connection()?.saveData ?? serverSaveData,
    () => serverSaveData,
  );
}
