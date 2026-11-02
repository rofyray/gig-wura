"use client";
import { createContext, useContext, type ReactNode } from "react";
const NonceContext = createContext("");
export function NonceProvider({
  nonce,
  children,
}: {
  nonce: string;
  children: ReactNode;
}) {
  return <NonceContext value={nonce}>{children}</NonceContext>;
}
export function useNonce() {
  return useContext(NonceContext);
}
