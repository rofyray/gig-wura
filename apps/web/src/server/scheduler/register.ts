import "server-only";
import { type Transaction } from "@gigwura/db";
import { registerKycTaskHandlers } from "@gigwura/server/kyc/index";
import { resetExpiredAvailability } from "@gigwura/server/users/index";
import { registerDailyMaintenance } from "@gigwura/server/scheduler/foundation";
import {
  registerTaskHandler,
  type TaskHandler,
} from "@gigwura/server/scheduler/queue";
import { dataRights } from "../users/dataRights";

const exportData: TaskHandler = (task, tx) =>
  dataRights().runExport(tx, task.refId);
const purgeAccount: TaskHandler = (task, tx) =>
  dataRights().purgeAccount(tx, task.refId);
async function dailyMaintenance(tx: Transaction) {
  await resetExpiredAvailability(tx);
  await dataRights().pruneExports(tx);
}
export function registerApplicationTasks() {
  registerKycTaskHandlers();
  registerTaskHandler("data_export", exportData);
  registerTaskHandler("account_purge", purgeAccount);
  registerDailyMaintenance(dailyMaintenance);
}
