import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";
import { classifyExpiries, ALERT_WINDOW_DAYS, type ExpiryItem } from "@/lib/sst/expiry-alert";

const fmt = (d: string) => d.split("-").reverse().join("/");

/** Lembrete exibido uma vez por sessão ao abrir o sistema: NRs vencidas e a vencer. */
export function SstExpiryAlert() {
  const { user, hasAnyRole } = useAuth();
  const navigate = useNavigate();
  const key = user ? `dpfreela.sst-alert.${user.id}` : "";
  const [open, setOpen] = useState(false);
  const enabled = !!user && hasAnyRole(["admin", "manager", "operator"] as any) && !sessionStorage.getItem(key);

  const q = useQuery({
    queryKey: ["sst-expiry-alert", user?.id],
    enabled,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const today = new Date().toLocaleDateString("en-CA");
      const lim = new Date(Date.now() + ALERT_WINDOW_DAYS * 864e5).toLocaleDateString("en-CA");
      const { data, error } = await (supabase as any).from("worker_sst_qualifications_current")
        .select("worker_id, nr_code, expires_at").not("expires_at", "is", null).lte("expires_at", lim);
      if (error) throw error;
      const ids = [...new Set((data ?? []).map((r: any) => r.worker_id))] as string[];
      if (!ids.length) return classifyExpiries([], today);
      const { data: ws } = await supabase.from("workers").select("id, full_name").in("id", ids).is("deleted_at", null);
      const names = new Map((ws ?? []).map((w) => [w.id, w.full_name]));
      const rows: ExpiryItem[] = (data ?? []).filter((r: any) => names.has(r.worker_id)).map((r: any) => ({ ...r, full_name: names.get(r.worker_id)! }));
      return classifyExpiries(rows, today);
    },
  });

  useEffect(() => {
    if (q.data && (q.data.expired.length || q.data.expiring.length)) { setOpen(true); sessionStorage.setItem(key, "1"); }
  }, [q.data, key]);

  if (!q.data) return null;
  const List = ({ items }: { items: ExpiryItem[] }) => (
    <ul className="max-h-48 overflow-y-auto space-y-1 text-sm">
      {items.map((i) => (
        <li key={`${i.worker_id}-${i.nr_code}`}>
          <button className="w-full flex justify-between gap-2 rounded px-2 py-1 text-left hover:bg-muted" onClick={() => { setOpen(false); navigate(`/workers/${i.worker_id}`); }}>
            <span className="truncate">{i.full_name} · {i.nr_code}</span><span className="shrink-0 text-muted-foreground">{fmt(i.expires_at)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-destructive" />Lembrete de NRs</DialogTitle>
          <DialogDescription>Providencie a renovação com antecedência.</DialogDescription>
        </DialogHeader>
        {q.data.expired.length > 0 && <div><p className="mb-1 text-sm font-semibold text-destructive">Vencidas ({q.data.expired.length})</p><List items={q.data.expired} /></div>}
        {q.data.expiring.length > 0 && <div><p className="mb-1 text-sm font-semibold">Vencem em até {ALERT_WINDOW_DAYS} dias ({q.data.expiring.length})</p><List items={q.data.expiring} /></div>}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Fechar</Button>
          <Button onClick={() => { setOpen(false); navigate("/sst"); }}>Abrir Painel de SST</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
