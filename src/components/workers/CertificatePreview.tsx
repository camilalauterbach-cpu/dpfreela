import { lazy, Suspense, useEffect, useState } from "react";
import { Eye, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePrivateFilePreview } from "@/hooks/usePrivateFilePreview";

const CertificatePdf = lazy(() => import("./CertificatePdf"));

/** Abre apenas arquivos privados autenticados, sem criar links reutilizáveis. */
export function CertificatePreview({ path, name }: { path: string; name: string }) {
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const { previewUrl, open, clear } = usePrivateFilePreview();
  useEffect(() => { setVisible(false); clear(); }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = async () => {
    setVisible(true); setFailed(false);
    try {
      const normalized = path.trim().replace(/^\//, "").replace(/^worker-documents\//, "");
      if (/^https?:/i.test(normalized)) throw new Error("Arquivo legado indisponível");
      await open("worker-documents", normalized);
    } catch { setFailed(true); }
  };
  const image = /\.(png|jpe?g|webp|gif)(?:$|\?)/i.test(path);
  return <span className="contents" onClick={(event) => event.stopPropagation()}>
    <Button type="button" variant="outline" size="icon" className="h-8 w-8 shrink-0 bg-card/80" aria-label={`Visualizar ${name}`} title={`Visualizar ${name}`}
      onClick={(event) => { event.stopPropagation(); void show(); }}><Eye className="h-4 w-4" /></Button>
    <Dialog open={visible} onOpenChange={(v) => { setVisible(v); if (!v) clear(); }}>
      <DialogContent className="max-w-4xl max-h-[90dvh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <DialogHeader><DialogTitle>Certificado — {name}</DialogTitle>
          <DialogDescription>Confira o comprovante sem baixar o arquivo no computador.</DialogDescription></DialogHeader>
        {failed ? <p role="alert" className="py-8 text-center text-sm text-destructive">Não foi possível visualizar o comprovante. Confira o arquivo na ficha do trabalhador.</p>
          : !previewUrl ? <div role="status" className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin" /><span className="sr-only">Carregando comprovante</span></div>
          : image ? <img src={previewUrl} alt={`Comprovante de ${name}`} className="max-h-[65dvh] w-full object-contain" onError={() => setFailed(true)} />
          : <Suspense fallback={<p role="status">Carregando comprovante…</p>}><CertificatePdf url={previewUrl} /></Suspense>}
      </DialogContent>
    </Dialog>
  </span>;
}
