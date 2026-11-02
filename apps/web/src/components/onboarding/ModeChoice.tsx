"use client";
import { useActions } from "@/components/auth/Actions";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/hooks/useT";
import { Checkbox, Button } from "@/ui/primitives";

import { useAction } from "@/components/auth/useAction";
export function ModeChoice() {
  const { chooseModes } = useActions().users;
  const t = useT(),
    router = useRouter();
  const [client, setClient] = useState(false),
    [freelancer, setFreelancer] = useState(false);
  const { error, pending, run } = useAction();
  return (
    <section className="gw-flow">
      <h1>{t("auth.mode.title")}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => chooseModes({ client, freelancer }),
            () =>
              router.push(
                client ? "/onboarding/client" : "/onboarding/freelancer",
              ),
          );
        }}
      >
        <div className="gw-flow-card">
          <Checkbox isSelected={client} onChange={setClient}>
            {t("auth.mode.client.title")}
          </Checkbox>
          <p>{t("auth.mode.client.body")}</p>
        </div>
        <div className="gw-flow-card">
          <Checkbox isSelected={freelancer} onChange={setFreelancer}>
            {t("auth.mode.freelancer.title")}
          </Checkbox>
          <p>{t("auth.mode.freelancer.body")}</p>
        </div>
        <p>{t("auth.mode.both")}</p>
        {error && <p role="alert">{t(error)}</p>}
        <Button
          type="submit"
          isDisabled={!client && !freelancer}
          isPending={pending}
        >
          {t("common.action.continue")}
        </Button>
      </form>
    </section>
  );
}
