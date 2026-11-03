import "server-only";
import { getDatabase, type Transaction } from "@gigwura/db";
import {
  registerJobTaskHandlers,
  ensureJobMaintenance,
} from "@gigwura/server/jobs/tasks";
import { registerKycTaskHandlers } from "@gigwura/server/kyc/index";
import { resetExpiredAvailability } from "@gigwura/server/users/index";
import { registerDailyMaintenance } from "@gigwura/server/scheduler/foundation";
import {
  registerTaskHandler,
  type TaskHandler,
} from "@gigwura/server/scheduler/queue";
import { dataRights } from "../users/dataRights";
import { registerContractTasks } from "@gigwura/server/contracts/index";
import {
  ensureDiscoveryMaintenance,
  registerDiscoveryTaskHandlers,
} from "@gigwura/server/search/maintenance";

import { registerReviewTasks } from "@gigwura/server/reviews/index";
import { registerRequestTasks } from "@gigwura/server/requests/index";
import { registerDisputeTasks } from "@gigwura/server/disputes/index";

const exportData: TaskHandler = (task, tx) =>
  dataRights().runExport(tx, task.refId);
const purgeAccount: TaskHandler = (task, tx) =>
  dataRights().purgeAccount(tx, task.refId);
async function dailyMaintenance(tx: Transaction) {
  await resetExpiredAvailability(tx);
  await dataRights().pruneExports(tx);
}
export async function registerApplicationTasks() {
  registerKycTaskHandlers();
  registerJobTaskHandlers();
  registerDiscoveryTaskHandlers();
  registerContractTasks();
  registerReviewTasks();
  registerRequestTasks();
  registerDisputeTasks();
  registerTaskHandler("data_export", exportData);
  registerTaskHandler("account_purge", purgeAccount);
  registerDailyMaintenance(dailyMaintenance);
  await getDatabase().transaction(async (tx) => {
    await ensureJobMaintenance(tx);
    await ensureDiscoveryMaintenance(tx);
  });
}
