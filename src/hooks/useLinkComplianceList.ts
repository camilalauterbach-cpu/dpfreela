import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ComplianceOverall, ComplianceDocument, ComplianceScore } from "./useLinkCompliance";

export interface ComplianceListFilters {
  compliance?: ComplianceOverall | null;
  doc?: string | null;
  jobRoleId?: string | null;
  search?: string | null;
  limit?: number;
  offset?: number;
}

export interface ComplianceListItem {
  link_id: string;
  worker_id: string;
  worker_name: string | null;
  job_role_id: string | null;
  job_role_name: string | null;
  overall: ComplianceOverall;
  score: ComplianceScore;
  documents: ComplianceDocument[];
}

export interface ComplianceListResult {
  schema_version: number;
  generated_at: string;
  total: number;
  limit: number;
  offset: number;
  items: ComplianceListItem[];
}

export async function fetchLinkComplianceList(filters: ComplianceListFilters): Promise<ComplianceListResult> {
  const { data, error } = await (supabase.rpc as any)("list_link_compliance", {
    p_compliance: filters.compliance ?? null,
    p_doc_code: filters.doc ?? null,
    p_job_role_id: filters.jobRoleId ?? null,
    p_search: filters.search ?? null,
    p_limit: filters.limit ?? 20,
    p_offset: filters.offset ?? 0,
  });
  if (error) throw error;
  return data as ComplianceListResult;
}

export function useLinkComplianceList(filters: ComplianceListFilters) {
  const {
    compliance = null,
    doc = null,
    jobRoleId = null,
    search = null,
    limit = 20,
    offset = 0,
  } = filters;

  return useQuery({
    queryKey: ["link-compliance-list", { compliance, doc, jobRoleId, search, limit, offset }],
    staleTime: 30_000,
    queryFn: () => fetchLinkComplianceList({ compliance, doc, jobRoleId, search, limit, offset }),
  });
}