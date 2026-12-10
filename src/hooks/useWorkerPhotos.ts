import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface WorkerPhotoDocument {
  worker_id: string;
  file_path: string | null;
  file_name: string;
  mime_type: string | null;
}

/** Metadata only, batched for the currently displayed workers. */
export function useWorkerPhotos(workerIds: string[]) {
  const ids = [...new Set(workerIds)].sort();
  return useQuery({
    queryKey: ["worker-photo-previews", ids],
    enabled: ids.length > 0,
    staleTime: 120_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("worker_documents")
        .select("worker_id, file_path, file_name, mime_type")
        .in("worker_id", ids).eq("document_type", "photo").is("deleted_at", null)
        .not("file_path", "is", null)
        .order("is_current", { ascending: false }).order("created_at", { ascending: false });
      if (error) throw error;
      const photos: Record<string, WorkerPhotoDocument> = {};
      for (const doc of data ?? []) {
        if (!photos[doc.worker_id]) photos[doc.worker_id] = doc;
      }
      return photos;
    },
  });
}