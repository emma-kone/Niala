"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FileText, FolderOpen, Loader2, Upload, X } from "lucide-react";
import { api, errText } from "@/services/api";
import { cn } from "@/utils/cn";
import { MAX_SOURCE_DOCUMENTS } from "@/server/domain/exercise-types";
import { SubjectIcon } from "@/components/subject-icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { uploadFiles, type UploadItem } from "@/views/student/Files/upload";
import type { Source } from "./create-form";
import type { ExerciseOptions } from "./types";

interface SubjectChoice {
  id: string;
  name: string;
  color: string;
  icon?: string | null;
}

const ACCEPTED_FILES = ".pdf,.docx,.pptx,.txt,.md";

export const sourceOf = (o: ExerciseOptions): Source => ({ id: o.document.id, name: o.document.name, ready: o.document.ready, kind: o.document.kind });
export const optionsOf = (id: string) => api.get<ExerciseOptions>(`/api/files/${id}/exercise-options`);

/** Documents sources : ceux déjà rangés dans une matière, ou un fichier venu d'ailleurs importé à l'instant. */
export function SourcesPicker({ title, hint, subjectId, sources, taken = 0, onChange, onUploading }: {
  title: React.ReactNode;
  hint: string;
  subjectId: string | null;
  sources: Source[];
  /** Documents déjà choisis ailleurs dans le formulaire : ils comptent dans le maximum. */
  taken?: number;
  onChange: (update: (list: Source[]) => Source[]) => void;
  /** Nombre de fichiers qui entrent en lecture (positif) ou en sortent (négatif). */
  onUploading: (delta: number) => void;
}) {
  const headingId = useId();
  const max = MAX_SOURCE_DOCUMENTS - taken;
  const [open, setOpen] = useState(false);
  const [subjects, setSubjects] = useState<SubjectChoice[]>([]);
  const [browsing, setBrowsing] = useState(subjectId ?? "");
  const [docs, setDocs] = useState<{ id: string; name: string }[] | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef(0);
  const full = sources.length >= max;

  useEffect(() => {
    api.get<{ subjects: SubjectChoice[] }>("/api/subjects").then((r) => { setSubjects(r.subjects); setBrowsing((b) => b || (r.subjects[0]?.id ?? "")); }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!open || !browsing) return;
    let cancelled = false;
    api
      .get<{ documents: { id: string; name: string }[] }>(`/api/subjects/${browsing}/documents`)
      .then((r) => !cancelled && setDocs(r.documents))
      .catch(() => !cancelled && setDocs([]));
    return () => {
      cancelled = true;
      setDocs(null);
    };
  }, [open, browsing]);

  async function add(id: string) {
    setError(null);
    try {
      const source = sourceOf(await optionsOf(id));
      onChange((list) => (list.some((s) => s.id === id) || list.length >= max ? list : [...list, source]));
    } catch (e) {
      setError(errText(e, "Ce document n'a pas pu être ajouté."));
    }
  }

  async function importFiles(files: File[]) {
    if (!files.length) return;
    // Plusieurs imports peuvent se chevaucher : la place restante tient compte des fichiers encore en cours de lecture.
    const room = Math.max(0, max - sources.length - pending.current);
    const accepted = files.slice(0, room);
    pending.current += accepted.length;
    onUploading(accepted.length);
    setError(files.length > room ? `${MAX_SOURCE_DOCUMENTS} documents maximum en tout : les fichiers en trop n'ont pas été importés.` : null);
    const items = accepted.map((f, i): UploadItem => ({ key: `${f.name}-${i}-${Date.now()}`, name: f.name, phase: "waiting" }));
    setUploads((u) => [...u, ...items]);
    const finished = new Map<string, UploadItem>(items.map((i) => [i.key, i]));
    await uploadFiles(accepted, { subjectId, folderId: null }, (key, patch) => {
      finished.set(key, { ...finished.get(key)!, ...patch });
      setUploads((u) => u.map((x) => (x.key === key ? { ...x, ...patch } : x)));
    }, items.map((i) => i.key));
    for (const item of finished.values()) {
      if (item.phase === "done" && item.documentId) {
        await add(item.documentId);
        setUploads((u) => u.filter((x) => x.key !== item.key));
      }
      pending.current -= 1;
      onUploading(-1);
    }
  }

  const selected = new Set(sources.map((s) => s.id));

  return (
    <section aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h2 id={headingId} className="font-semibold">{title}</h2>
          <p className="typo-meta mt-0.5">{hint}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {subjects.length > 0 && <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="gap-1.5 rounded-full" disabled={full}><FolderOpen className="h-3.5 w-3.5" aria-hidden /> Mes matières</Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 space-y-2 rounded-2xl p-3">
              <Select value={browsing} onValueChange={setBrowsing}>
                <SelectTrigger aria-label="Matière" className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={s.id}><span className="flex items-center gap-2"><SubjectIcon icon={s.icon} name={s.name} color={s.color} size="xs" /> {s.name}</span></SelectItem>)}</SelectContent>
              </Select>
              <ul className="max-h-60 space-y-px overflow-y-auto">
                {docs === null && <li className="px-2 py-1 text-xs text-muted-foreground">Chargement…</li>}
                {docs?.length === 0 && <li className="px-2 py-1 text-xs text-muted-foreground">Aucun document dans cette matière.</li>}
                {docs?.map((d) => (
                  <li key={d.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                      <Checkbox checked={selected.has(d.id)} disabled={!selected.has(d.id) && full} onCheckedChange={(c) => (c === true ? void add(d.id) : onChange((list) => list.filter((s) => s.id !== d.id)))} />
                      <span className="min-w-0 flex-1 truncate">{d.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>}
          <input ref={input} type="file" multiple accept={ACCEPTED_FILES} className="hidden" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; void importFiles(files); }} />
          <Button type="button" variant="outline" size="sm" className="gap-1.5 rounded-full" disabled={full} onClick={() => input.current?.click()}><Upload className="h-3.5 w-3.5" aria-hidden /> Importer</Button>
        </div>
      </div>
      {(sources.length > 0 || uploads.length > 0) && (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2" aria-label="Documents choisis">
          {sources.map((s) => (
            <li key={s.id} className={cn("flex items-center gap-2 rounded-2xl bg-muted/50 py-2 pl-3 pr-2 text-sm", !s.ready && "ring-1 ring-destructive")}>
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" title={s.name}>{s.name}</span>
                {!s.ready && <span className="block text-xs text-destructive">Texte non extrait : document inutilisable</span>}
              </span>
              <button type="button" aria-label={`Retirer ${s.name}`} className="rounded-full p-1 text-muted-foreground hover:bg-background hover:text-foreground" onClick={() => onChange((list) => list.filter((x) => x.id !== s.id))}><X className="h-3.5 w-3.5" aria-hidden /></button>
            </li>
          ))}
          {uploads.map((u) => (
            <li key={u.key} className="flex items-center gap-2 rounded-2xl bg-muted/50 py-2 pl-3 pr-2 text-sm">
              {u.phase === "error" ? <X className="h-4 w-4 shrink-0 text-destructive" aria-hidden /> : <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" title={u.name}>{u.name}</span>
                <span className={cn("block text-xs", u.phase === "error" ? "text-destructive" : "text-muted-foreground")}>{u.phase === "error" ? (u.message ?? "Import impossible.") : "Import et lecture du fichier…"}</span>
              </span>
              {u.phase === "error" && <button type="button" aria-label={`Fermer ${u.name}`} className="rounded-full p-1 text-muted-foreground hover:bg-background" onClick={() => setUploads((list) => list.filter((x) => x.key !== u.key))}><X className="h-3.5 w-3.5" aria-hidden /></button>}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </section>
  );
}
