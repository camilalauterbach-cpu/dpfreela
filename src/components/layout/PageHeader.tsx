import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  /** Cor suave do painel: uma família por área do sistema. */
  tone?: "lavanda" | "menta" | "pessego";
  className?: string;
}

const TONE = {
  lavanda: "from-lavanda/60",
  menta: "from-menta/70",
  pessego: "from-pessego/70",
} as const;

/** Cabeçalho editorial da mesa de direção: identidade discreta e ações no mesmo eixo. */
export function PageHeader({ title, description, actions, onBack, backLabel = "Voltar", tone = "lavanda", className }: PageHeaderProps) {
  return (
    <header className={cn("flex min-w-0 flex-col gap-4 rounded-xl border border-hairline bg-gradient-to-br via-card to-card px-4 py-4 shadow-card xl:flex-row xl:items-end xl:justify-between sm:px-6 sm:py-5", TONE[tone], className)}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {onBack && (
          <Button type="button" variant="ghost" size="icon" className="-ml-2 mt-0.5 shrink-0" onClick={onBack} aria-label={backLabel}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
        )}
        <div className="relative min-w-0 pl-4 before:absolute before:bottom-1 before:left-0 before:top-1 before:w-0.5 before:rounded-full before:bg-uva before:content-['']">
          <h1 className="text-balance break-words font-heading text-2xl font-bold leading-tight text-grafite sm:text-3xl">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-pretty text-sm leading-6 text-muted-foreground">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex min-w-0 flex-wrap items-center gap-2 xl:max-w-[50%] xl:justify-end">{actions}</div>}
    </header>
  );
}
