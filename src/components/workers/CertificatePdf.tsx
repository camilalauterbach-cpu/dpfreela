import { useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Button } from "@/components/ui/button";
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export default function CertificatePdf({ url }: { url: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    setError(false); setPage(1); setReady(false);
    const task = pdfjs.getDocument(url);
    let active = true;
    task.promise.then(doc => { if (active) setPdf(doc); }).catch(() => { if (active) setError(true); });
    return () => { active = false; setPdf(null); void task.destroy(); };
  }, [url]);
  useEffect(() => {
    if (!pdf) return;
    let active = true;
    let render: pdfjs.RenderTask | undefined;
    setReady(false);
    void pdf.getPage(page).then(p => {
      if (!active || !canvas.current) return;
      const viewport = p.getViewport({ scale: 1.5 });
      canvas.current.width = viewport.width; canvas.current.height = viewport.height;
      render = p.render({ canvasContext: canvas.current.getContext("2d")!, viewport });
      return render.promise.then(() => { if (active) setReady(true); });
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; render?.cancel(); };
  }, [pdf, page]);
  return <div className="space-y-3">
    {error ? <p role="alert" className="text-sm text-destructive">Não foi possível exibir este PDF. Confira o arquivo cadastrado.</p> : <>
      {pdf && <div className="flex items-center justify-between gap-2 text-sm">
        <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</Button>
        <span className="tabular">Página {page} de {pdf.numPages}</span>
        <Button size="sm" variant="outline" disabled={page === pdf.numPages} onClick={() => setPage(p => p + 1)}>Próxima</Button>
      </div>}
      {!ready && <p role="status" className="text-center text-sm text-muted-foreground">Carregando página…</p>}
      <canvas ref={canvas} aria-label={`Página ${page} do comprovante`} data-testid="certificate-pdf-page" data-ready={ready} className="h-auto w-full rounded-md border" />
    </>}
  </div>;
}
