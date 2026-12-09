import { useRef, useState } from "react";
import { Search, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { lookupCnpj, registryForCnpj, type CompanyRegistry } from "@/lib/cnpj-lookup";
import { CompanyRegistryDetails } from "./CompanyRegistryDetails";

export function CnpjLookup({ cnpj, value, onResult }: { cnpj: string; value: unknown; onResult: (result: CompanyRegistry) => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ cnpj: string; message: string } | null>(null);
  const current = useRef(cnpj); current.current = cnpj;
  const registry = registryForCnpj(value, cnpj);
  const consult = async () => {
    const requested = cnpj.replace(/\D/g, "");
    setLoading(true); setError(null);
    try {
      const result = await lookupCnpj(requested);
      if (current.current.replace(/\D/g, "") === requested) onResult(result);
    } catch (err) { setError({ cnpj: requested, message: err instanceof Error ? err.message : "Não foi possível consultar." }); }
    finally { setLoading(false); }
  };
  return <div className="space-y-3">
    <Button type="button" variant="outline" disabled={loading || !cnpj.trim()} onClick={consult}>{loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}Consultar CNPJ</Button>
    {error?.cnpj === cnpj.replace(/\D/g, "") && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
    {registry && <CompanyRegistryDetails value={registry} />}
  </div>;
}
