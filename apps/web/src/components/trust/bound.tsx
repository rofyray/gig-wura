import type { ComponentProps } from "react";
import { trustActions } from "@/server/trust/bindings";
import { ReportBlockControls } from "./ReportBlockControls";
export function BoundReportBlockControls(
  props: Omit<ComponentProps<typeof ReportBlockControls>, "actions">,
) {
  return <ReportBlockControls {...props} actions={trustActions} />;
}
