import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Which worker documents appear in the worker/link checklists.
 * Rule: required types always show; optional types show only when enabled in
 * Settings (show_in_worker_checklist) or when the worker already has a file.
 * Proof of address is satisfied by a filled address (no file needed).
 */
export function useWorkerDocVisibility(workerId: string) {
  const types = useQuery({
    queryKey: ["doc-types-visibility"],
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("document_types")
        .select("code, completion_requirement, show_in_worker_checklist, is_active");
      if (error) throw error;
      const m = new Map<string, { required: boolean; show: boolean }>();
      for (const r of data ?? []) {
        const k = String(r.code).toLowerCase();
        if (!m.has(k) || r.is_active) m.set(k, { required: r.completion_requirement === "required", show: !!r.show_in_worker_checklist });
      }
      return m;
    },
  });
  const worker = useQuery({
    queryKey: ["worker-address", workerId],
    enabled: !!workerId,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workers").select("address, city, state, zip_code").eq("id", workerId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const addressFilled = isAddressFilled(worker.data);
  const isVisible = (code: string, hasDoc: boolean) => {
    if (hasDoc) return true;
    const t = types.data?.get(code.toLowerCase());
    if (!types.data) return true;
    return !!t && (t.required || t.show);
  };
  return { isVisible, addressFilled, ready: !!types.data };
}

export function isAddressFilled(w: { address?: string | null; city?: string | null; state?: string | null } | null | undefined) {
  return !!(w?.address?.trim() && w?.city?.trim() && w?.state?.trim());
}
