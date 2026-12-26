"use client";

import { useState } from "react";
import { FileType2, Loader2 } from "lucide-react";
import { notify } from "@/components/notifications";
import { PdfDialog, type GeneratedPdf } from "@/components/pdf/pdf-dialog";
import { errText } from "@/services/api";

/** Rapport en PDF, ouvert dans Niala avant d'être téléchargé. */
export function ReportPdfButton({ href, title }: { href: string; title: string }) {
  const [busy, setBusy] = useState(false);
  const [pdf, setPdf] = useState<GeneratedPdf | null>(null);

  async function open() {
    setBusy(true);
    try {
      const res = await fetch(href, { credentials: "same-origin" });
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error);
      setPdf({ title, blob: await res.blob() });
    } catch (e) {
      notify({ description: errText(e, "Le PDF n'a pas pu être préparé."), variant: "error" });
    }
    setBusy(false);
  }

  return (
    <>
      <button type="button" onClick={() => void open()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <FileType2 className="h-3.5 w-3.5" aria-hidden />}PDF
      </button>
      <PdfDialog pdf={pdf} onClose={() => setPdf(null)} />
    </>
  );
}
