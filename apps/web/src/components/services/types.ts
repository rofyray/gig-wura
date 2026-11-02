import type { ServiceDraft } from "@gigwura/shared/schemas/marketplace";
export type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      errorKey: string;
      fieldErrors?: Record<string, string>;
      params?: Readonly<Record<string, string | number>>;
    };
export type EditorActions = {
  save: (input: {
    id: string;
    draft: ServiceDraft;
    confirmReview: boolean;
  }) => Promise<ActionResult<{ status: string; updatedAt: Date }>>;
  submit: (input: {
    serviceId: string;
  }) => Promise<ActionResult<{ slug: string }>>;
  removeMedia: (input: {
    serviceId: string;
    path: string;
  }) => Promise<ActionResult<unknown>>;
};
export const serviceLinks = {
  home: "/dashboard",
  explore: "/browse",
  jobs: "/jobs",
  messages: "/messages",
  contracts: "/contracts",
  wallet: "/wallet",
  account: "/profile/edit",
};
