"use client";
import { useMemo, useSyncExternalStore } from "react";
import { createClient } from "../supabase/browser";
import {
  RealtimeStore,
  idleSnapshot,
  type Table,
  type Snapshot,
  type Resource,
} from "./store";
import { supabaseTransport } from "./supabase";

let store: RealtimeStore | undefined;
const noopSubscribe = () => () => {};
export function useRealtimeRows<T extends Table>(
  table: T,
  id?: string | null,
): Snapshot<T> & { retry: () => void } {
  const view = useMemo(() => {
    if (typeof window === "undefined")
      return {
        subscribe: noopSubscribe,
        getSnapshot: () => idleSnapshot as Snapshot<T>,
        getServerSnapshot: () => idleSnapshot as Snapshot<T>,
        retry: () => {},
      };
    store ??= new RealtimeStore(supabaseTransport(createClient()));
    const resource: Resource | null =
      table === "notifications" ? { table } : id ? { table, id } : null;
    return store.view<T>(resource);
  }, [table, id]);
  const snapshot = useSyncExternalStore(
    view.subscribe,
    view.getSnapshot,
    view.getServerSnapshot,
  );
  return { ...snapshot, retry: view.retry };
}
