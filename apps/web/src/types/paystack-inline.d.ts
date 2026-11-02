declare module "@paystack/inline-js" {
  type Callbacks = {
    onSuccess?: (value: { reference: string }) => void;
    onCancel?: () => void;
    onError?: (error: { message: string }) => void;
    onLoad?: (value: {
      id: string | number;
      accessCode: string;
      customer: unknown;
    }) => void;
  };
  export default class Paystack {
    resumeTransaction(accessCode: string, callbacks?: Callbacks): unknown;
    cancelTransaction(id: string | number): void;
  }
}
