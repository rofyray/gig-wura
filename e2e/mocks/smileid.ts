import { createServer } from "node:http";

// W0 scaffold only. L-KYC implements the outcomes in PRD 05 §4.2.
export function createSmileIdMock() {
  return createServer((_request, response) => {
    response.writeHead(501, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({ error: "Smile ID mock operation not implemented" }),
    );
  });
}
