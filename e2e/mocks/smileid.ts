import { createServer, type IncomingMessage } from "node:http";

export interface SmileIdMockOptions {
  tokenStatus?: number;
  verificationStatus?: "processing" | "clear" | "block" | "attention" | "error";
  onToken?: (form: FormData) => void;
  onReplay?: (jobId: string) => void;
}
async function body(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    size += data.length;
    if (size > 65536) throw new Error("Too large");
    chunks.push(data);
  }
  return Buffer.concat(chunks);
}
/** Local-only protocol mock. It never contacts Smile ID or retains submitted identity data. */
export function createSmileIdMock(options: SmileIdMockOptions = {}) {
  return createServer((request, response) => {
    void (async () => {
      const path = request.url ?? "";
      response.setHeader("Content-Type", "application/json");
      if (path === "/v3/token" && request.method === "POST") {
        if (
          !request.headers["smileid-api-key"] ||
          !request.headers["smileid-partner-id"]
        ) {
          response.writeHead(401);
          response.end('{"status":"unauthorized"}');
          return;
        }
        const data = await body(request);
        if (data.length) {
          const form = await new Response(data, {
            headers: {
              "Content-Type": String(request.headers["content-type"] ?? ""),
            },
          }).formData();
          options.onToken?.(form);
        }
        const status = options.tokenStatus ?? 200;
        response.writeHead(status);
        response.end(
          JSON.stringify(
            status === 200
              ? { token: "local-smileid-session" }
              : { status: "mock_error" },
          ),
        );
        return;
      }
      if (!request.headers["smileid-token"]) {
        response.writeHead(401);
        response.end('{"status":"unauthorized"}');
        return;
      }
      const statusMatch = /^\/v3\/status\/(job_[0-9a-z]{26})$/.exec(path);
      if (statusMatch && request.method === "GET") {
        const status = options.verificationStatus ?? "processing";
        response.writeHead(status === "processing" ? 202 : 200);
        response.end(JSON.stringify({ job_id: statusMatch[1], status }));
        return;
      }
      const replay = /^\/v3\/replay\/(job_[0-9a-z]{26})$/.exec(path);
      if (replay?.[1] && request.method === "POST") {
        options.onReplay?.(replay[1]);
        response.writeHead(202);
        response.end('{"status":"accepted"}');
        return;
      }
      response.writeHead(404);
      response.end('{"status":"not_found"}');
    })().catch(() => {
      if (!response.headersSent) response.writeHead(400);
      response.end('{"status":"bad_request"}');
    });
  });
}
