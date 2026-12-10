import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Fetch with the current JWT/RLS; never issue a reusable Storage bearer link. */
export function usePrivateFilePreview() {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const request = useRef(0);
  const objectUrl = useRef<string | null>(null);
  const clear = () => {
    request.current += 1;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    setPreviewUrl(null);
  };
  useEffect(() => () => {
    request.current += 1;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);
  const open = async (bucket: string, path: string) => {
    clear();
    const current = request.current;
    const { data, error } = await supabase.storage.from(bucket).download(path);
    if (current !== request.current) return false;
    if (error || !data) throw new Error("Não foi possível carregar o documento.");
    objectUrl.current = URL.createObjectURL(data);
    setPreviewUrl(objectUrl.current);
    return true;
  };
  const showError = () => { clear(); setPreviewUrl("error"); };
  return { previewUrl, open, clear, showError };
}