import { Badge } from "@/components/ui/badge";
import type { OrderStatus } from "@/db/schema";
import { ORDER_STATUS_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<OrderStatus, string> = {
  pending_payment: "bg-muted text-muted-foreground",
  paid: "bg-amber-100 text-amber-900",
  in_production: "bg-blue-100 text-blue-900",
  shipped: "bg-indigo-100 text-indigo-900",
  delivered: "bg-green-100 text-green-900",
  canceled: "bg-red-50 text-red-800",
};

export function StatusBadge({ status, paidAfterCancel }: { status: OrderStatus; paidAfterCancel?: boolean }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge variant="secondary" className={cn(STATUS_STYLE[status])}>
        {ORDER_STATUS_LABEL[status]}
      </Badge>
      {paidAfterCancel && <Badge variant="destructive">Pago após cancelar</Badge>}
    </span>
  );
}
