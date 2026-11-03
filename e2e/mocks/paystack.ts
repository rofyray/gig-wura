import { createServer, type IncomingMessage } from "node:http";
import { createHmac } from "node:crypto";
import { pathToFileURL } from "node:url";
export type Scenario =
  | "success"
  | "failed"
  | "abandoned"
  | "amount_mismatch"
  | "currency_mismatch"
  | "pending"
  | "transfer_failed"
  | "transfer_reversed"
  | "refund_failed"
  | "refund_needs_attention"
  | "timeout"
  | "insufficient_balance";
type Charge = {
  id: number;
  reference: string;
  amount: number;
  status: string;
  currency: string;
  channel: string;
  fees: number;
  paid_at: string | null;
};
type Transfer = {
  reference: string;
  amount: number;
  recipient: string;
  status: string;
  transfer_code: string;
  currency: string;
};
type Refund = {
  id: number;
  amount: number;
  currency: string;
  status: string;
  merchant_note: string;
  transaction: string;
};
async function readBody(req: IncomingMessage) {
  let raw = "";
  for await (const part of req) {
    raw += String(part);
    if (raw.length > 65536) throw new Error("Body too large");
  }
  const data: unknown = raw ? JSON.parse(raw) : {};
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new Error("Invalid body");
  return data as Record<string, unknown>;
}
export function createPaystackMock(
  options: {
    secret?: string | undefined;
    webhookUrl?: string;
    webhookDelayMs?: number;
  } = {},
) {
  const secret = options.secret ?? "sk_test_gigwura_mock";
  const scenarios = new Map<string, Scenario>();
  const charges = new Map<string, Charge>();
  const transfers = new Map<string, Transfer>();
  const refunds = new Map<number, Refund>();
  let nextId = 1;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  async function emit(event: string, data: unknown, url = options.webhookUrl) {
    if (
      !url ||
      !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)
    )
      throw new Error("Mock webhook requires localhost");
    const body = JSON.stringify({ event, data });
    return fetch(url, {
      method: "POST",
      redirect: "error",
      headers: {
        "content-type": "application/json",
        "x-paystack-signature": createHmac("sha512", secret)
          .update(body)
          .digest("hex"),
      },
      body,
      signal: AbortSignal.timeout(3000),
    });
  }
  function schedule(event: string, data: unknown) {
    if (!options.webhookUrl) return;
    const timer = setTimeout(() => {
      timers.delete(timer);
      void emit(event, data).catch(() => undefined);
    }, options.webhookDelayMs ?? 10);
    timers.add(timer);
  }
  const server = createServer((req, res) => {
    void (async () => {
      const send = (
        data: unknown,
        status = 200,
        message = "Mock request rejected",
      ) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            status: status === 200,
            data,
            message: status === 200 ? "ok" : message,
          }),
        );
      };
      if (req.headers.authorization !== `Bearer ${secret}`)
        return send(null, 401);
      const url = new URL(req.url ?? "/", "http://localhost");
      const p = req.method === "POST" ? await readBody(req) : {};
      // Authenticated fixtures for the local browser suite; cannot target application references.
      if (url.pathname === "/_test/flagged-fixture" && req.method === "POST") {
        const reference = typeof p.reference === "string" ? p.reference : "";
        if (!/^e2e-flagged-[0-9a-f-]{36}$/.test(reference))
          return send(null, 400);
        if (p.operation === "seed") {
          if (charges.has(reference)) return send(null, 409);
          const charge = {
            id: nextId++,
            reference,
            amount: 150000,
            status: "success",
            currency: "GHS",
            channel: "mobile_money",
            fees: 2925,
            paid_at: new Date().toISOString(),
          };
          charges.set(reference, charge);
          return send(charge);
        }
        const charge = charges.get(reference);
        if (!charge) return send(null, 404);
        if (p.operation === "refund") {
          if (
            [...refunds.values()].some(
              (r) => r.transaction === String(charge.id),
            )
          )
            return send(null, 409);
          const refund = {
            id: nextId++,
            status: "processed",
            merchant_note: "Verified external fixture refund",
            transaction: String(charge.id),
            amount: charge.amount,
            currency: charge.currency,
          };
          refunds.set(refund.id, refund);
          return send(refund);
        }
        if (p.operation === "cleanup") {
          for (const [id, refund] of refunds)
            if (refund.transaction === String(charge.id)) refunds.delete(id);
          charges.delete(reference);
          scenarios.delete(reference);
          return send({ removed: true });
        }
        return send(null, 400);
      }
      const ref = String(
        typeof p.reference === "string"
          ? p.reference
          : decodeURIComponent(url.pathname.split("/").at(-1) ?? ""),
      );
      const scenario =
        scenarios.get(ref) ?? req.headers["x-mock-scenario"] ?? "success";
      if (scenario === "timeout") return;
      if (url.pathname === "/transaction/initialize" && req.method === "POST") {
        if (p.currency !== "GHS") return send(null, 400);
        if (charges.has(ref))
          return send(null, 400, "Duplicate Transaction Reference");
        const amount = Number(p.amount);
        charges.set(ref, {
          id: nextId++,
          reference: ref,
          amount,
          status: "pending",
          currency: "GHS",
          channel: "mobile_money",
          fees: Math.round(amount * 0.0195),
          paid_at: null,
        });
        return send({
          access_code: `access-${ref}`,
          authorization_url: `https://checkout.paystack.com/mock-${ref}`,
          reference: ref,
        });
      }
      if (url.pathname.startsWith("/transaction/verify/")) {
        const c = charges.get(ref);
        if (!c) return send(null, 404);
        const status = ["failed", "abandoned", "pending"].includes(
          String(scenario),
        )
          ? String(scenario)
          : "success";
        const result = {
          ...c,
          status,
          amount: c.amount + (scenario === "amount_mismatch" ? 1 : 0),
          currency: scenario === "currency_mismatch" ? "NGN" : c.currency,
          paid_at: status === "success" ? new Date().toISOString() : null,
        };
        charges.set(ref, result);
        return send(result);
      }
      if (url.pathname === "/transaction")
        return send(
          [...charges.values()].slice(
            (Number(url.searchParams.get("page") ?? 1) - 1) * 100,
            Number(url.searchParams.get("page") ?? 1) * 100,
          ),
        );
      if (url.pathname === "/bank/resolve")
        return send({
          account_number: url.searchParams.get("account_number"),
          account_name: "Adjoa Mensah",
        });
      if (url.pathname === "/bank")
        return send(
          url.searchParams.has("type")
            ? [{ name: "MTN", code: "MTN", type: "mobile_money", active: true }]
            : [
                {
                  id: 9,
                  name: "GCB Bank",
                  code: "040100",
                  type: "ghipss",
                  active: true,
                },
                {
                  id: 10,
                  name: "Bank of Ghana",
                  code: "000",
                  type: "ghipss",
                  active: true,
                },
              ],
        );
      if (url.pathname === "/transferrecipient")
        return p.currency === "GHS"
          ? send({
              recipient_code: `RCP_${nextId++}`,
              details: { account_name: p.name, bank_name: "Mock Bank" },
            })
          : send(null, 400);
      if (url.pathname === "/balance")
        return send([
          {
            currency: "GHS",
            balance:
              scenarios.get("balance") === "insufficient_balance"
                ? 0
                : 100000000,
          },
        ]);
      if (url.pathname === "/transfer" && req.method === "POST") {
        if (p.currency !== "GHS") return send(null, 400);
        const existing = transfers.get(ref);
        if (existing) return send(existing);
        const t = {
          reference: ref,
          amount: Number(p.amount),
          recipient: String(p.recipient),
          status:
            scenario === "transfer_failed"
              ? "failed"
              : scenario === "transfer_reversed"
                ? "reversed"
                : "success",
          transfer_code: `TRF_${nextId++}`,
          currency: "GHS",
        };
        transfers.set(ref, t);
        schedule(`transfer.${t.status}`, t);
        return send(t);
      }
      if (url.pathname.startsWith("/transfer/verify/"))
        return transfers.has(ref) ? send(transfers.get(ref)) : send(null, 404);
      if (url.pathname === "/transfer")
        return send(
          [...transfers.values()].slice(
            (Number(url.searchParams.get("page") ?? 1) - 1) * 100,
            Number(url.searchParams.get("page") ?? 1) * 100,
          ),
        );
      if (
        url.pathname.startsWith("/refund/retry_with_customer_details/") &&
        req.method === "POST"
      ) {
        const id = Number(url.pathname.split("/").at(-1));
        const refund = refunds.get(id);
        const details = p.refund_account_details as
          Record<string, unknown> | undefined;
        if (!refund) return send(null, 404);
        if (
          refund.status !== "needs-attention" ||
          details?.currency !== "GHS" ||
          !/^\d{6,20}$/.test(String(details?.account_number)) ||
          !["9", "10"].includes(String(details?.bank_id))
        )
          return send(null, 400);
        refund.status = "processed";
        const charge = [...charges.values()].find(
          (item) => String(item.id) === refund.transaction,
        );
        schedule("refund.processed", {
          status: refund.status,
          transaction_reference: charge?.reference,
          refund_reference: `processor-${refund.id}`,
          amount: refund.amount,
          currency: refund.currency,
        });
        return send(refund);
      }
      if (url.pathname === "/refund" && req.method === "POST") {
        if (p.currency !== "GHS") return send(null, 400);
        const charge =
          charges.get(String(p.transaction)) ??
          [...charges.values()].find(
            (item) => String(item.id) === String(p.transaction),
          );
        if (!charge) return send(null, 404);
        const choice =
          scenarios.get(charge.reference) ?? req.headers["x-mock-scenario"];
        const r = {
          id: nextId++,
          amount: Number(p.amount),
          currency: "GHS",
          transaction: String(charge.id),
          merchant_note: String(p.merchant_note),
          status:
            choice === "refund_failed"
              ? "failed"
              : choice === "refund_needs_attention"
                ? "needs-attention"
                : "processed",
        };
        refunds.set(r.id, r);
        schedule(`refund.${r.status}`, {
          status: r.status,
          transaction_reference: charge.reference,
          refund_reference: r.status === "pending" ? null : `processor-${r.id}`,
          amount: String(p.amount),
          currency: "GHS",
        });
        return send(r);
      }
      if (url.pathname === "/refund") {
        const transactionId = url.searchParams.get("transaction") ?? "";
        if (!/^\d+$/.test(transactionId)) return send(null, 400);
        const page = Number(url.searchParams.get("page") ?? 1);
        return send(
          [...refunds.values()]
            .filter((r) => r.transaction === transactionId)
            .slice((page - 1) * 100, page * 100),
        );
      }
      return send(null, 404);
    })().catch(() => {
      res.writeHead(400);
      res.end();
    });
  });
  server.on("close", () => {
    for (const timer of timers) clearTimeout(timer);
  });
  return Object.assign(server, {
    scenarios,
    charges,
    transfers,
    refunds,
    emitWebhook: emit,
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  createPaystackMock({ secret: process.env.PAYSTACK_SECRET_KEY }).listen(
    4010,
    "127.0.0.1",
  );
}
