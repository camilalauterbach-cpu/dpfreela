import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { getSafeContentType } from "@/lib/upload-validation";
import { getOrCreateAttempt, performIdempotentWorkerDocumentUpload } from "@/lib/worker-document-upload-attempt";
import { Camera, Download, Loader2, User } from "lucide-react";

interface Props { workerId: string; workerName: string; canEdit: boolean }

/** Worker photo: the current "photo" document, kept forever in the worker's files and downloadable any time. */
export function WorkerPhoto({ workerId, workerName, canEdit }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data } = useQuery({
    queryKey: ["worker-photo", workerId],
    queryFn: async () => {
      const [{ data: type }, { data: docs }] = await Promise.all([
        supabase.from("document_types").select("id").eq("code", "photo").maybeSingle(),
        supabase.from("worker_documents").select("id, file_path, file_name, mime_type, is_current, created_at")
          .eq("worker_id", workerId).eq("document_type", "photo").is("deleted_at", null)
          .not("file_path", "is", null).order("is_current", { ascending: false }).order("created_at", { ascending: false }).limit(1),
      ]);
      return { typeId: (type as any)?.id as string | undefined, doc: (docs ?? [])[0] as any };
    },
  });

  useEffect(() => {
    let alive = true; let made: string | null = null;
    setUrl(null);
    if (data?.doc?.file_path) {
      supabase.storage.from("worker-documents").download(data.doc.file_path).then(({ data: blob }) => {
        if (!alive || !blob) return;
        made = URL.createObjectURL(blob); setUrl(made);
      });
    }
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [data?.doc?.file_path]);

  const mime = (data?.doc?.mime_type ?? "").toLowerCase();
  const isImage = mime.startsWith("image/") || /\.(jpe?g|png|webp|gif|bmp)$/i.test(data?.doc?.file_name ?? "");

  const download = () => {
    if (!url) return;
    const a = document.createElement("a");
    const ext = data?.doc?.file_name?.split(".").pop() || "jpg";
    a.href = url; a.download = `foto_${workerName.replace(/\s+/g, "_")}.${ext}`; a.click();
  };

  const upload = async (file: File) => {
    if (!data?.typeId) return;
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      toast({ title: "Foto inválida", description: "Envie uma imagem (JPG, PNG ou WEBP) de até 10 MB.", variant: "destructive" }); return;
    }
    setBusy(true);
    try {
      const ext = file.name.split(".").pop() ?? "jpg";
      const { attempt } = getOrCreateAttempt(workerId, data.typeId, file, () => `${workerId}/photo/${Date.now()}.${ext}`);
      await performIdempotentWorkerDocumentUpload(supabase as any, {
        workerId, documentTypeId: data.typeId, currentDocumentId: data.doc?.is_current ? data.doc.id : null,
        file, storagePath: attempt.storagePath, contentType: getSafeContentType(file), category: "photo", status: "uploaded",
        issuedAt: null, explicitExpiresAt: null,
      } as any);
      toast({ title: "Foto salva" });
      qc.invalidateQueries({ queryKey: ["worker-photo", workerId] });
      qc.invalidateQueries({ queryKey: ["worker-photo-previews"] });
      qc.invalidateQueries({ queryKey: ["worker-documents", workerId] });
      qc.invalidateQueries({ queryKey: ["worker-completion", workerId] });
    } catch {
      toast({ title: "Não foi possível salvar a foto", description: "Tente novamente em instantes.", variant: "destructive" });
    } finally { setBusy(false); }
  };

  return (
    <div className="flex shrink-0 flex-col items-center gap-2">
      <div className="flex h-32 w-24 items-center justify-center overflow-hidden rounded-lg border border-hairline bg-muted/50 shadow-card sm:h-40 sm:w-32">
        {url && isImage ? <img src={url} alt={`Foto de ${workerName}`} className="h-full w-full object-cover" /> : <User className="h-8 w-8 text-muted-foreground" />}
      </div>
      <div className="flex gap-1">
        {url && <Button size="icon" variant="ghost" className="h-7 w-7" onClick={download} aria-label="Baixar foto"><Download className="h-3.5 w-3.5" /></Button>}
        {canEdit && <Button size="icon" variant="ghost" className="h-7 w-7" disabled={busy} onClick={() => input.current?.click()} aria-label={url ? "Trocar foto" : "Enviar foto"}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
        </Button>}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} />
    </div>
  );
}
