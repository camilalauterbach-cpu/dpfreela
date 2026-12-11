import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Superfície única para busca, filtros e atalhos de uma listagem. */
export function FilterPanel({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("space-y-3 rounded-xl border border-hairline bg-card p-3 shadow-card sm:p-4", className)}
      {...props}
    />
  );
}
