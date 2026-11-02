"use client";
import { createContext, useContext, useSyncExternalStore } from "react";
export const SaveDataContext = createContext(false);
type Network = EventTarget & { saveData?: boolean };
const connection = () =>
  (navigator as Navigator & { connection?: Network }).connection;
const subscribe = (callback: () => void) => {
  const c = connection();
  c?.addEventListener("change", callback);
  return () => c?.removeEventListener("change", callback);
};
export function useSaveData(serverSaveData?: boolean) {
  const inherited = useContext(SaveDataContext);
  const enabled = serverSaveData ?? inherited;
  return useSyncExternalStore(
    subscribe,
    () => connection()?.saveData ?? enabled,
    () => enabled,
  );
}
