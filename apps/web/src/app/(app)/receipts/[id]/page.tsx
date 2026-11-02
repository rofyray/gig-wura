import { receiptDetail } from "@/server/payments/queries";
import { ReceiptDetail } from "@/components/securepay/Receipts";
export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <ReceiptDetail data={await receiptDetail((await params).id)} />;
}
