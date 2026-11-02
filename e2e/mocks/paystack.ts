import { createServer } from "node:http";

// W0 scaffold only. L-PAY implements provider scenarios and signed webhooks.
// Unknown operations fail loudly instead of returning a false payment success.
export function createPaystackMock() {
  return createServer((_request, response) => {
    response.writeHead(501, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        status: false,
        message: "Paystack mock operation not implemented",
      }),
    );
  });
}
