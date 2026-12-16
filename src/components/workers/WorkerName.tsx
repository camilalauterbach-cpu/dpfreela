import { Link } from "react-router-dom";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type Props = {
  name: string;
  workerId?: string;
  className?: string;
};

/** Nome em uma linha nas listagens; o clique revela o nome completo sem navegar. */
export function WorkerName({ name, workerId, className }: Props) {
  if (!name || name === "—") return <span className={className}>{name || "—"}</span>;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={name}
          aria-label={`Ver nome completo: ${name}`}
          onClick={(event) => event.stopPropagation()}
          className={cn("block min-w-0 max-w-full cursor-pointer truncate text-left", className)}
        >
          {name}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={12}
        className="w-80 max-w-[calc(100vw-2rem)] border-hairline shadow-raised"
        aria-label="Nome completo"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="text-xs font-medium text-muted-foreground">Nome completo</p>
        <p className="mt-1 break-words font-heading text-base font-semibold leading-6 text-grafite">{name}</p>
        {workerId && (
          <Link
            to={`/workers/${workerId}`}
            className="mt-3 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Abrir ficha do trabalhador
          </Link>
        )}
      </PopoverContent>
    </Popover>
  );
}
