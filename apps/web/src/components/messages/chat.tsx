"use client";
import { SafetyNote } from "@/components/trust/SafetyNote";
import { useContractActions } from "@/components/contracts/action-context";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { AttachmentRef } from "@gigwura/shared/schemas/messaging";
import { attachmentSchema } from "@gigwura/shared/schemas/common";
import { z } from "zod";
import { useConversationMessages } from "@/hooks/useConversationMessages";

import { Download, FileUpload } from "@/components/workroom/files";
import { mergeMessages, type MessageRow as ChatRow } from "./history";
type ChatProps = {
  conversationId: string;
  contractId: string | null;
  userId: string;
  initial: ChatRow[];
};
export function Chat(props: ChatProps) {
  return <ChatSession key={props.conversationId} {...props} />;
}
function ChatSession({
  conversationId,
  contractId,
  userId,
  initial,
}: ChatProps) {
  const { sendMessageAction, markConversationRead, olderMessages } =
    useContractActions();

  const t = useTranslations(),
    realtime = useConversationMessages(conversationId),
    [received, setReceived] = useState<ChatRow[]>([]),
    [older, setOlder] = useState<ChatRow[]>([]),
    [optimistic, setOptimistic] = useState<ChatRow[]>([]),
    [body, setBody] = useState(""),
    [files, setFiles] = useState<AttachmentRef[]>([]),
    [uploading, setUploading] = useState(false),
    [sending, setSending] = useState(false),
    [error, setError] = useState(""),
    [masked, setMasked] = useState(false),
    [hasOlder, setHasOlder] = useState(initial.length === 50),
    [loading, setLoading] = useState(false),
    top = useRef<HTMLDivElement>(null),
    scroller = useRef<HTMLDivElement>(null),
    atBottom = useRef(true),
    historyHeight = useRef<number | null>(null);
  const current = realtime.messages.map((m) => ({
    id: m.id,
    senderId: m.sender_id,
    body: m.body,
    masked: m.masked,
    attachments: m.attachments,
    system: m.system,
    createdAt: m.created_at,
  }));
  useEffect(() => {
    setReceived((previous) =>
      mergeMessages(
        previous,
        realtime.messages.map((m) => ({
          id: m.id,
          senderId: m.sender_id,
          body: m.body,
          masked: m.masked,
          attachments: m.attachments,
          system: m.system,
          createdAt: m.created_at,
        })),
      ),
    );
  }, [realtime.messages]);
  const rows = mergeMessages(older, initial, received, current, optimistic);
  const latest = rows.at(-1)?.id;
  useLayoutEffect(() => {
    const node = scroller.current;
    if (node && atBottom.current) node.scrollTop = node.scrollHeight;
  }, [latest]);
  useLayoutEffect(() => {
    const node = scroller.current;
    if (node && historyHeight.current !== null) {
      node.scrollTop += node.scrollHeight - historyHeight.current;
      historyHeight.current = null;
    }
  }, [older.length]);
  useEffect(() => {
    void markConversationRead({ conversationId });
  }, [conversationId, latest]);
  useEffect(() => {
    const node = top.current;
    if (!node || !hasOlder || loading || !rows[0]) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries[0]?.isIntersecting) return;
      setLoading(true);
      void olderMessages({
        conversationId,
        beforeId: rows[0]!.id,
      })
        .then((result) => {
          if (result.ok) {
            historyHeight.current = scroller.current?.scrollHeight ?? null;
            setOlder((previous) => [...result.data, ...previous]);
            setHasOlder(result.data.length === 50);
          } else setError(result.errorKey);
        })
        .finally(() => setLoading(false));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [conversationId, hasOlder, loading, rows[0]?.id]);
  async function send() {
    if (sending) return;
    const pending = `pending-${crypto.randomUUID()}`,
      original = body;
    setSending(true);
    setError("");
    setMasked(false);
    setOptimistic((items) => [
      ...items,
      {
        id: pending,
        senderId: userId,
        body,
        masked: false,
        attachments: files,
        system: null,
        createdAt: new Date(),
      },
    ]);
    setBody("");
    try {
      const result = await sendMessageAction({
        conversationId,
        body: original,
        attachments: files,
      });
      setOptimistic((items) => items.filter((m) => m.id !== pending));
      if (!result.ok) {
        setError(result.errorKey);
        setBody(original);
      } else {
        setOptimistic((items) => [...items, result.data]);
        setMasked(result.data.masked);
        setFiles([]);
      }
    } catch {
      setOptimistic((items) => items.filter((m) => m.id !== pending));
      setBody(original);
      setError("errors.network");
    } finally {
      setSending(false);
    }
  }
  return (
    <>
      <SafetyNote variant="message" />
      <div
        className="workroom-chat"
        aria-live="polite"
        ref={scroller}
        onScroll={() => {
          const node = scroller.current;
          if (node)
            atBottom.current =
              node.scrollHeight - node.scrollTop - node.clientHeight < 80;
        }}
      >
        <div ref={top}>{loading && t("common.label.loading")}</div>
        {rows.map((m) => {
          const system = z
            .object({
              type: z.string(),
              params: z.record(z.string(), z.union([z.string(), z.number()])),
            })
            .safeParse(m.system);
          const attachments = z
            .array(attachmentSchema)
            .safeParse(m.attachments);
          return system.success ? (
            <p className="workroom-system" key={m.id}>
              {t(
                system.data.type.startsWith("offer_")
                  ? `messages.system.${system.data.type}`
                  : `activity.${system.data.type}`,
                {
                  actor: "",
                  name: "",
                  title: "",
                  amount: "",
                  ...system.data.params,
                },
              )}
            </p>
          ) : (
            <div
              className="workroom-bubble"
              data-own={m.senderId === userId}
              key={m.id}
            >
              <p>{m.body}</p>
              {attachments.success &&
                attachments.data.map((file) => (
                  <Download key={file.path} file={file} />
                ))}
              {m.id.startsWith("pending-") && (
                <small>{t("messages.sending")}</small>
              )}
            </div>
          );
        })}
      </div>
      <form
        className="workroom-composer"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <label>
          {t("messages.input.placeholder")}
          <textarea
            required
            maxLength={4000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        {contractId ? (
          <FileUpload
            contractId={contractId}
            files={files}
            maxFiles={5}
            onBusyChange={setUploading}
            onChange={setFiles}
          />
        ) : (
          <p className="workroom-meta">{t("messages.attachmentsAfterHire")}</p>
        )}
        {masked && <p role="status">{t("messages.maskedSender")}</p>}
        {error && (
          <p role="alert" className="workroom-error">
            {t(error)}
          </p>
        )}
        <button type="submit" disabled={sending || uploading || !body.trim()}>
          {t("common.action.send")}
        </button>
      </form>
    </>
  );
}
