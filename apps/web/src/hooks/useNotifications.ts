"use client";
import { useRealtimeRows } from "../lib/realtime/useRealtimeRows";

/** Latest 50 notifications, newest first; read_at updates arrive on the same channel. */
export function useNotifications() {
  const { data, ...state } = useRealtimeRows("notifications");
  return { notifications: data, ...state };
}
