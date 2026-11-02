/** No provider message, query, token or row data enters the public error. */
export class RealtimeLoadError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryable: boolean;
  constructor(status: number, code: string = "") {
    super("Realtime snapshot unavailable");
    this.status = status;
    this.code = /^[A-Z0-9]{1,12}$/.test(code) ? code : "UNKNOWN";
    this.retryable =
      ![401, 403].includes(status) &&
      this.code !== "42501" &&
      !/^PGRST30[0-9]$/.test(this.code) &&
      ([0, 408, 425, 429, 500, 502, 503, 504].includes(status) ||
        /^(08[A-Z0-9]{3}|40001|40P01|53300|53400|57014|57P0[123])$/.test(
          this.code,
        ));
  }
}
