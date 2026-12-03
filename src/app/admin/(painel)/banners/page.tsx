import { ArrowDown, ArrowUp } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth";
import { bannerStatus, DESKTOP_SIZE, listAllBanners, type BannerStatus } from "@/lib/banners";
import { formatDateTime } from "@/lib/format";
import { moveBannerAction } from "./actions";

export const metadata: Metadata = { title: "Banners" };

const STATUS: Record<BannerStatus, { label: string; className?: string; variant: "secondary" | "outline" }> = {
  live: { label: "No ar", variant: "secondary", className: "bg-green-100 text-green-900" },
  scheduled: { label: "Agendado", variant: "secondary", className: "bg-amber-100 text-amber-900" },
  ended: { label: "Encerrado", variant: "outline" },
  inactive: { label: "Inativo", variant: "outline" },
};

function period(startsAt: Date | null, endsAt: Date | null): string {
  if (!startsAt && !endsAt) return "Sem período";
  if (startsAt && endsAt) return `${formatDateTime(startsAt)} a ${formatDateTime(endsAt)}`;
  return startsAt ? `A partir de ${formatDateTime(startsAt)}` : `Até ${formatDateTime(endsAt!)}`;
}

function MoveButton({ id, to, label, disabled, children }: {
  id: number;
  to: "up" | "down";
  label: string;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <form action={moveBannerAction}>
      <input type="hidden" name="bannerId" value={id} />
      <input type="hidden" name="to" value={to} />
      <Button type="submit" variant="outline" size="icon-sm" aria-label={label} title={label} disabled={disabled}>
        {children}
      </Button>
    </form>
  );
}

export default async function AdminBannersPage() {
  await requireAdmin();
  const items = await listAllBanners();
  const now = new Date();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-serif text-3xl">Banners</h1>
        <Button asChild>
          <Link href="/admin/banners/novo">Novo banner</Link>
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Aparecem no alto da página inicial, nesta ordem. Com mais de um no ar, a loja mostra um carrossel.
      </p>

      {items.length === 0 ? (
        <p className="text-muted-foreground">Nenhum banner cadastrado.</p>
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">Imagem</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Período</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="w-24">Ordem</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((b, i) => {
                const status = STATUS[bannerStatus(b, now)];
                return (
                  <TableRow key={b.id}>
                    <TableCell>
                      <Image
                        src={b.desktopImageUrl}
                        alt=""
                        width={DESKTOP_SIZE.width}
                        height={DESKTOP_SIZE.height}
                        sizes="144px"
                        className="w-36 rounded"
                      />
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <Link href={`/admin/banners/${b.id}`} className="text-clay-700 hover:underline">
                        {b.altText}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm">{period(b.startsAt, b.endsAt)}</TableCell>
                    <TableCell>
                      <Badge variant={status.variant} className={status.className}>
                        {status.label}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <MoveButton id={b.id} to="up" label="Subir" disabled={i === 0}>
                          <ArrowUp />
                        </MoveButton>
                        <MoveButton id={b.id} to="down" label="Descer" disabled={i === items.length - 1}>
                          <ArrowDown />
                        </MoveButton>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
