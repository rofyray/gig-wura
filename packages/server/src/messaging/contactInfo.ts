import type { ContactMatchKind } from "@gigwura/shared/schemas/messaging";
const words = "zero|oh|one|two|three|four|five|six|seven|eight|nine";
/** Find spans in the original string so normalization never exposes an unmasked copy. */
export function maskContactInfo(text: string, opts: { hasContract: boolean }) {
  if (opts.hasContract)
    return { text, masked: false, matches: [] as ContactMatchKind[] };
  const spans: { start: number; end: number; kind: ContactMatchKind }[] = [];
  const add = (
    regex: RegExp,
    kind: ContactMatchKind,
    test?: (s: string, index: number) => boolean,
  ) => {
    for (const match of text.matchAll(regex))
      if (!test || test(match[0], match.index))
        spans.push({
          start: match.index,
          end: match.index + match[0].length,
          kind,
        });
  };
  add(
    /\b[A-Z0-9._%+-]+\s*(?:@|\[at\]|\(at\))\s*[A-Z0-9.-]+\s*(?:\.|\[dot\]|\(dot\))\s*[A-Z]{2,}\b/gi,
    "email",
  );
  add(
    /(?:https?:\/\/)?(?:www\.)?(?:wa\.me|(?:api\.|web\.)?whatsapp\.com)\/[^\s<>]+/gi,
    "whatsapp",
  );
  add(
    /(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)\/[^\s<>]+/gi,
    "telegram",
  );
  add(
    /(?<![\w])(?:\+|00)?\d(?:[\s().-]*\d){8,14}(?![\w])/g,
    "phone",
    (s, index) => {
      const digits = s.replace(/\D/g, "");
      const before = text.slice(Math.max(0, index - 24), index);
      if (
        /(?:invoice|order|reference|ref|GH₵|GHS|USD|amount|budget|price)\s*[:#-]?\s*$/i.test(
          before,
        )
      )
        return false;
      if (/^(?:0\d{9}|233\d{9})$/.test(digits) || /^\+|^00/.test(s))
        return true;
      return /(?:call|phone|momo|number|whatsapp|telegram|text me|contact)\D{0,12}$/i.test(
        before,
      );
    },
  );
  add(
    new RegExp(`\\b(?:${words})(?:[\\s,.-]+(?:${words}|\\d)){8,14}\\b`, "gi"),
    "phone",
  );
  if (!spans.length)
    return { text, masked: false, matches: [] as ContactMatchKind[] };
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  let output = "",
    end = 0;
  for (const span of spans) {
    if (span.start >= end) output += text.slice(end, span.start) + "•••";
    end = Math.max(end, span.end);
  }
  output += text.slice(end);
  return {
    text: output,
    masked: true,
    matches: [...new Set(spans.map((s) => s.kind))],
  };
}
