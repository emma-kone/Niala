"use client";

import dynamic from "next/dynamic";
import { Download, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const PdfViewer = dynamic(() => import("./pdf-viewer"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center" role="status" aria-label="Chargement"><Loader2 className="h-5 w-5 animate-spin" aria-hidden /></div>,
});

export interface GeneratedPdf {
  title: string;
  blob: Blob;
}

/** Nom de fichier accepté par tous les systèmes. */
const fileName = (title: string) => `${title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "document"}.pdf`;

function download({ title, blob }: GeneratedPdf) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName(title);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** PDF fabriqué par Niala, ouvert dans l'application avec un bouton pour le télécharger. */
export function PdfDialog({ pdf, onClose }: { pdf: GeneratedPdf | null; onClose: () => void }) {
  return (
    <Dialog open={!!pdf} onOpenChange={(open) => !open && onClose()}>
      {pdf && (
        <DialogContent showCloseButton={false} className="flex h-dvh max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[92dvh] sm:max-w-5xl sm:rounded-lg">
          <header className="flex items-center gap-2 border-b px-3 py-2">
            <DialogTitle className="min-w-0 flex-1 truncate text-base leading-normal">{pdf.title}</DialogTitle>
            <DialogDescription className="sr-only">Aperçu du PDF, avec un bouton pour le télécharger.</DialogDescription>
            <Button size="sm" className="gap-1.5" onClick={() => download(pdf)}><Download className="h-4 w-4" aria-hidden /> Télécharger</Button>
            <DialogClose asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Fermer"><X className="h-4 w-4" aria-hidden /></Button>
            </DialogClose>
          </header>
          <div className="min-h-0 flex-1"><PdfViewer src={pdf.blob} fileName={pdf.title} /></div>
        </DialogContent>
      )}
    </Dialog>
  );
}
