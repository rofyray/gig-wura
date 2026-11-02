"use client";
import { useRealtimeRows } from "../lib/realtime/useRealtimeRows";

export function useMilestoneRow(milestoneId: string | null | undefined) {
  const { data, ...state } = useRealtimeRows("milestones", milestoneId);
  return { milestone: data[0] ?? null, ...state };
}
