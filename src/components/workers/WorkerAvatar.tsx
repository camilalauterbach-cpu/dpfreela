import { useEffect, useRef, useState } from "react";
import { User } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { WorkerPhotoDocument } from "@/hooks/useWorkerPhotos";

export function WorkerAvatar({ photo, name }: { photo?: WorkerPhotoDocument; name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "100px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    setUrl(null);
    setFailed(false);
    const image = photo?.mime_type?.startsWith("image/") || /\.(jpe?g|png|webp|gif|bmp)$/i.test(photo?.file_name ?? "");
    if (visible && image && photo?.file_path) {
      void supabase.storage.from("worker-documents").download(photo.file_path).then(({ data, error }) => {
        if (!alive || error || !data) return;
        objectUrl = URL.createObjectURL(data);
        setUrl(objectUrl);
      }).catch(() => { if (alive) setFailed(true); });
    }
    return () => { alive = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [visible, photo?.file_path, photo?.file_name, photo?.mime_type]);
  return (
    <span ref={ref} className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted" title={name}>
      {url && !failed
        ? <img src={url} alt={`Foto de ${name}`} className="h-full w-full object-cover" onError={() => setFailed(true)} />
        : <User aria-hidden="true" className="h-6 w-6 text-muted-foreground" />}
    </span>
  );
}