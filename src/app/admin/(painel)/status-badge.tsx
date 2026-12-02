import type { OrderStatus } from "@/db/schema";
import { ORDER_STATUS_LABEL } from "@/lib/format";

const STATUS_STYLE: Record<OrderStatus, string> = {
  pending_payment: "bg-sand-100 text-ink/70",
  paid: "bg-amber-100 text-amber-900",
  in_production: "bg-blue-100 text-blue-900",
  shipped: "bg-indigo-100 text-indigo-900",
  delivered: "bg-green-100 text-green-900",
  canceled: "bg-red-50 text-red-800",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>
      {ORDER_STATUS_LABEL[status]}
    </span>
  );
}
