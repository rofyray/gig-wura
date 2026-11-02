import { receiptList, pageNumber } from "@/server/payments/queries";
import { ReceiptList } from "@/components/securepay/Receipts";
export default async function ReceiptsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; kind?: string }>;
}) {
  const params = await searchParams,
    page = pageNumber(params.page);
  return (
    <ReceiptList data={await receiptList(page, params.kind)} page={page} />
  );
}
