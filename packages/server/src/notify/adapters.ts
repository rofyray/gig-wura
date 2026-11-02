import "server-only";
import { createLogger } from "../log";
export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  idempotencyKey: string;
}
export interface SmsMessage {
  to: string;
  text: string;
  idempotencyKey: string;
}
export interface EmailAdapter {
  readonly name: "resend" | "console";
  send(message: EmailMessage): Promise<void>;
}
export interface SmsAdapter {
  readonly name: "arkesel" | "hubtel" | "console";
  send(message: SmsMessage): Promise<void>;
}
export type EmailDriver = EmailAdapter;
export type SmsDriver = SmsAdapter;
export function normalizeSmsPhone(input: string) {
  const digits = input.replace(/[\s().-]/g, "");
  const phone = /^0\d{9}$/.test(digits)
    ? `+233${digits.slice(1)}`
    : /^233\d{9}$/.test(digits)
      ? `+${digits}`
      : digits;
  if (!/^\+233\d{9}$/.test(phone))
    throw new Error("Invalid Ghana phone number");
  return phone;
}
const basic =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const extended = "^{}\\[~]|€";
/** Bound user-controlled parameters in septets using the same alphabet as delivery. */
export function normalizeSmsParameter(value: string | number, maxSeptets = 25) {
  const normalized = String(value)
    .replace(/[`‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s/g, " ");
  let output = "",
    size = 0;
  for (const char of normalized) {
    const safe = basic.includes(char) || extended.includes(char) ? char : " ";
    const cost = extended.includes(safe) ? 2 : 1;
    if (size + cost > maxSeptets) break;
    output += safe;
    size += cost;
  }
  return output;
}
// Extended GSM characters cost two septets. Never silently truncate OTPs.
export function assertSmsText(text: string) {
  let size = 0;
  for (const char of text) {
    if (basic.includes(char)) size++;
    else if (extended.includes(char)) size += 2;
    else throw new Error("SMS requires GSM-7 text");
  }
  if (!size || size > 160) throw new Error("SMS exceeds one segment");
}
export function consoleEmail(write?: (line: string) => void): EmailAdapter {
  return {
    name: "console",
    send(message) {
      createLogger(message.idempotencyKey, write)("email.console", {
        to: "[REDACTED_EMAIL]",
        subject: message.subject,
        text: message.text,
      });
      return Promise.resolve();
    },
  };
}
export function consoleSms(write?: (line: string) => void): SmsAdapter {
  return {
    name: "console",
    send(message) {
      normalizeSmsPhone(message.to);
      assertSmsText(message.text);
      // OTP content and contact data must never enter logs, including local logs.
      createLogger(message.idempotencyKey, write)("sms.console", {
        delivery: "accepted",
      });
      return Promise.resolve();
    },
  };
}
async function post(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  fetcher: typeof fetch,
) {
  let response: Response;
  try {
    response = await fetcher(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw new Error("Notification provider unavailable");
  }
  if (!response.ok)
    throw new Error(`Notification provider HTTP ${response.status}`);
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    throw new Error("Invalid notification provider response");
  }
}
export function resendEmail(options: {
  apiKey: string;
  from: string;
  fetch?: typeof fetch;
}): EmailAdapter {
  if (!options.apiKey || !options.from)
    throw new Error("Resend configuration missing");
  return {
    name: "resend",
    async send(message) {
      const data = await post(
        "https://api.resend.com/emails",
        {
          Authorization: `Bearer ${options.apiKey}`,
          "Idempotency-Key": message.idempotencyKey,
        },
        {
          from: options.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
        },
        options.fetch ?? fetch,
      );
      if (typeof data.id !== "string")
        throw new Error("Resend did not accept email");
    },
  };
}
export function arkeselSms(options: {
  apiKey: string;
  senderId: string;
  fetch?: typeof fetch;
}): SmsAdapter {
  if (!options.apiKey || !options.senderId)
    throw new Error("Arkesel configuration missing");
  return {
    name: "arkesel",
    async send(message) {
      assertSmsText(message.text);
      const data = await post(
        "https://sms.arkesel.com/api/v2/sms/send",
        { "api-key": options.apiKey },
        {
          sender: options.senderId,
          message: message.text,
          recipients: [normalizeSmsPhone(message.to)],
        },
        options.fetch ?? fetch,
      );
      if (
        data.status !== "success" ||
        !Array.isArray(data.data) ||
        !data.data.some(
          (entry: unknown) =>
            !!entry &&
            typeof entry === "object" &&
            "id" in entry &&
            typeof entry.id === "string",
        )
      )
        throw new Error("Arkesel did not accept SMS");
    },
  };
}
export function hubtelSms(options: {
  clientId: string;
  clientSecret: string;
  senderId: string;
  fetch?: typeof fetch;
}): SmsAdapter {
  if (!options.clientId || !options.clientSecret || !options.senderId)
    throw new Error("Hubtel configuration missing");
  return {
    name: "hubtel",
    async send(message) {
      assertSmsText(message.text);
      const data = await post(
        "https://sms.hubtel.com/v1/messages/send",
        {
          Authorization: `Basic ${Buffer.from(`${options.clientId}:${options.clientSecret}`).toString("base64")}`,
        },
        {
          from: options.senderId,
          to: normalizeSmsPhone(message.to),
          content: message.text,
          clientReference: message.idempotencyKey,
          registeredDelivery: true,
        },
        options.fetch ?? fetch,
      );
      const accepted = data.data;
      if (
        !accepted ||
        typeof accepted !== "object" ||
        !("messageId" in accepted) ||
        typeof accepted.messageId !== "string" ||
        !accepted.messageId
      )
        throw new Error("Hubtel did not accept SMS");
    },
  };
}
export function configuredAdapters() {
  const emailDriver = process.env.EMAIL_DRIVER ?? "console";
  const smsDriver = process.env.SMS_DRIVER ?? "console";
  const email =
    emailDriver === "console"
      ? consoleEmail()
      : emailDriver === "resend"
        ? resendEmail({
            apiKey: process.env.RESEND_API_KEY ?? "",
            from: process.env.EMAIL_FROM ?? "",
          })
        : null;
  const sms =
    smsDriver === "console"
      ? consoleSms()
      : smsDriver === "arkesel"
        ? arkeselSms({
            apiKey: process.env.SMS_API_KEY ?? "",
            senderId: process.env.SMS_SENDER_ID ?? "",
          })
        : smsDriver === "hubtel"
          ? hubtelSms({
              clientId: process.env.HUBTEL_CLIENT_ID ?? "",
              clientSecret: process.env.SMS_API_KEY ?? "",
              senderId: process.env.SMS_SENDER_ID ?? "",
            })
          : null;
  if (!email || !sms) throw new Error("Unknown notification driver");
  return { email, sms };
}
