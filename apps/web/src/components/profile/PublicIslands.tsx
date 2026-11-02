"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { useSaveData } from "@/hooks/useSaveData";
import { Button, Dialog } from "@/ui/primitives";
export function ShareProfile({ title }: { title: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false),
    [fallback, setFallback] = useState(false);
  return (
    <div className="gw-flow-actions">
      <Button
        tone="outline"
        onPress={() => {
          void (async () => {
            if (navigator.share) {
              try {
                await navigator.share({ title, url: location.href });
                return;
              } catch {
                /* Sharing can be cancelled; retain manual fallbacks. */
              }
            }
            setFallback(true);
          })();
        }}
      >
        {t("common.action.share")}
      </Button>
      {fallback && (
        <>
          <Button
            tone="outline"
            onPress={() => {
              void (async () => {
                try {
                  await navigator.clipboard.writeText(location.href);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              })();
            }}
          >
            {t(copied ? "common.action.copied" : "common.action.copyLink")}
          </Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(typeof location !== "undefined" ? location.href : "")}`}
            target="_blank"
            rel="noreferrer"
          >
            {t("common.action.shareWhatsApp")}
          </a>
        </>
      )}
    </div>
  );
}
export function PortfolioMedia({
  title,
  media,
}: {
  title: string;
  media: { url: string; thumb: string; kind: "image" | "pdf" }[];
}) {
  const t = useT();
  const saveData = useSaveData();
  const [loaded, setLoaded] = useState(false),
    [active, setActive] = useState<number | null>(null);
  return (
    <>
      {saveData && !loaded ? (
        <Button tone="outline" onPress={() => setLoaded(true)}>
          {t("common.action.showMore")}
        </Button>
      ) : (
        media.map((item, index) =>
          item.kind === "pdf" ? (
            <a key={item.url} href={item.url} target="_blank" rel="noreferrer">
              {title}
            </a>
          ) : (
            <button
              key={item.url}
              type="button"
              onClick={() => setActive(index)}
              aria-label={title}
              style={{ border: 0, padding: 0, background: "none" }}
            >
              <img
                src={item.thumb}
                alt={title}
                loading="lazy"
                width={400}
                height={300}
                style={{ width: "100%", height: "auto", borderRadius: 16 }}
              />
            </button>
          ),
        )
      )}
      <Dialog
        title={title}
        closeLabel={t("common.action.close")}
        isOpen={active !== null}
        onOpenChange={(open) => {
          if (!open) setActive(null);
        }}
      >
        {active !== null && (
          <img
            src={media[active]!.url}
            alt={title}
            style={{
              maxWidth: "100%",
              maxHeight: "75vh",
              objectFit: "contain",
            }}
          />
        )}
      </Dialog>
    </>
  );
}
