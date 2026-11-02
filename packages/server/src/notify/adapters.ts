import "server-only";
import { createLogger } from "../log";
export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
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
      createLogger(message.idempotencyKey, write)("sms.console", {
        to: message.to,
        text: message.text,
      });
      return Promise.resolve();
    },
  };
}
/** W1 installs real provider drivers. Never silently replace a requested live driver. */
export function configuredAdapters() {
  if (
    process.env.EMAIL_DRIVER !== "console" ||
    process.env.SMS_DRIVER !== "console"
  )
    throw new Error("Notification provider drivers are not configured");
  return { email: consoleEmail(), sms: consoleSms() };
}
