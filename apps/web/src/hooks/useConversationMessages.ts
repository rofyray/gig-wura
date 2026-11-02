"use client";
import { useRealtimeRows } from "../lib/realtime/useRealtimeRows";

/** Last 50 messages, oldest first. Shares a channel across mounted consumers. */
export function useConversationMessages(
  conversationId: string | null | undefined,
) {
  const { data, ...state } = useRealtimeRows("messages", conversationId);
  return { messages: data, ...state };
}
