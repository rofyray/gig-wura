"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
type Candidate = {
  id: string;
  displayName: string;
  headline: string | null;
  handle: string;
};
export function ConciergePanel({
  id,
  shortlist,
  claimed,
  status,
  available,
  candidates,
  change,
  search,
}: {
  id: string;
  shortlist: {
    freelancerId: string;
    note?: string | undefined;
    displayName?: string | undefined;
  }[];
  claimed: boolean;
  status: string;
  available: boolean;
  candidates: Candidate[];
  change: (input: unknown) => Promise<{ ok: boolean; errorKey?: string }>;
  search: (query: string) => Promise<Candidate[]>;
}) {
  const t = useTranslations("admin.operations"),
    all = useTranslations(),
    router = useRouter(),
    [query, setQuery] = useState(""),
    [results, setResults] = useState(candidates),
    [selected, setSelected] = useState(
      shortlist.map((row) => ({ ...row, note: row.note ?? "" })),
    ),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState<string | null>(null);
  async function act(operation: string) {
    setBusy(true);
    try {
      const response = await change({
        id,
        operation,
        ...(operation === "replace" ? { items: selected } : {}),
      });
      setMessage(
        response.ok
          ? "admin.operations.saved"
          : (response.errorKey ?? "errors.generic"),
      );
      if (response.ok) router.refresh();
    } catch {
      setMessage("errors.generic");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="admin-review-form">
      <h3>{t("shortlist")}</h3>
      <p>{t("shortlistHint")}</p>
      {!available && <p>{t("unavailable")}</p>}
      {["new", "shortlisting"].includes(status) && (
        <>
          <form
            className="admin-tools"
            onSubmit={(event) => {
              void (async () => {
                event.preventDefault();
                setBusy(true);
                try {
                  setResults(await search(query));
                } catch {
                  setMessage("errors.generic");
                } finally {
                  setBusy(false);
                }
              })();
            }}
          >
            <label className="gw-field">
              {t("candidateSearch")}
              <input
                className="gw-input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                maxLength={100}
              />
            </label>
            <button className="gw-button" disabled={busy}>
              {t("search")}
            </button>
          </form>
          <ul className="admin-candidates">
            {results.map((candidate) => (
              <li key={candidate.id}>
                <strong>{candidate.displayName}</strong>
                <p>{candidate.headline}</p>
                <button
                  className="gw-button"
                  disabled={
                    selected.length >= 3 ||
                    selected.some((row) => row.freelancerId === candidate.id) ||
                    !available
                  }
                  onClick={() =>
                    setSelected([
                      ...selected,
                      {
                        freelancerId: candidate.id,
                        note: "",
                        displayName: candidate.displayName,
                      },
                    ])
                  }
                >
                  {t("select")}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {selected.map((row, index) => (
        <article key={row.freelancerId}>
          <p>
            {results.find((item) => item.id === row.freelancerId)
              ?.displayName ??
              row.displayName ??
              t("noValue")}
          </p>
          <label className="gw-field">
            {t("candidateNote")}
            <textarea
              className="gw-input"
              maxLength={500}
              value={row.note}
              disabled={!available || !["new", "shortlisting"].includes(status)}
              onChange={(event) =>
                setSelected(
                  selected.map((item, i) =>
                    i === index ? { ...item, note: event.target.value } : item,
                  ),
                )
              }
            />
          </label>
          {["new", "shortlisting"].includes(status) && (
            <button
              className="gw-button"
              disabled={!available}
              onClick={() =>
                setSelected(
                  selected.filter(
                    (item) => item.freelancerId !== row.freelancerId,
                  ),
                )
              }
            >
              {t("remove")}
            </button>
          )}
        </article>
      ))}
      <div className="admin-tools">
        {["new", "shortlisting"].includes(status) && (
          <>
            <button
              className="gw-button"
              disabled={!available || busy}
              onClick={() => void act("assign")}
            >
              {t("assignToMe")}
            </button>
            <button
              className="gw-button"
              disabled={!available || busy || selected.length < 1}
              onClick={() => void act("replace")}
            >
              {t("saveShortlist")}
            </button>
            <button
              className="gw-button"
              disabled={
                !available ||
                busy ||
                !claimed ||
                shortlist.length < 2 ||
                shortlist.length > 3 ||
                JSON.stringify(selected) !==
                  JSON.stringify(
                    shortlist.map((row) => ({ ...row, note: row.note ?? "" })),
                  )
              }
              onClick={() => void act("send")}
            >
              {t("sendShortlist")}
            </button>
          </>
        )}
        {status === "sent" && (
          <button
            className="gw-button"
            disabled={!available || busy}
            onClick={() => void act("hired")}
          >
            {t("markHired")}
          </button>
        )}
        {status !== "closed" && (
          <button
            className="gw-button"
            disabled={!available || busy}
            onClick={() => void act("close")}
          >
            {t("markClosed")}
          </button>
        )}
      </div>
      {message && <p role="status">{all(message)}</p>}
    </section>
  );
}
