"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import { errText, postStream } from "@/lib/client-api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/** Mise en forme commune des réponses ; chaque laboratoire y ajoute la sienne. */
export const ANSWER_CLASS = "space-y-2 break-words text-sm leading-relaxed [&_code]:font-code [&_li]:ml-4 [&_ol]:list-decimal [&_p_code]:rounded [&_p_code]:bg-muted [&_p_code]:px-1 [&_ul]:list-disc";

type Message<R> = { role: "user"; content: string } | { role: "assistant"; content: string; reply: R };

interface Props<R> {
  endpoint: string;
  /** Contexte joint à chaque question (code, diagramme, sélection…), lu au moment de l'envoi. */
  context: () => object;
  title: string;
  intro: string;
  quick: string[];
  waiting: string;
  placeholder: string;
  footnote: ReactNode;
  className: string;
  /** Avec une clé, la discussion est gardée jusqu'à la fermeture de l'onglet. */
  storageKey?: string;
  /** `reply` est absent tant que la réponse est en cours de rédaction ; `update` y note un état à garder (proposition appliquée…). */
  renderAnswer: (content: string, reply?: R, update?: (patch: Partial<R>) => void) => ReactNode;
}

/** Discussion avec l'assistant IA d'un laboratoire : envoi, réponse en flux, questions rapides. */
export function LabChat<R extends { text: string }>({ endpoint, context, title, intro, quick, waiting, placeholder, footnote, className, storageKey, renderAnswer }: Props<R>) {
  const [messages, setMessages] = useState<Message<R>[]>(() => {
    if (!storageKey) return [];
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]") as Message<R>[];
      return saved.filter((m) => m.role === "user" || m.reply);
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState("");
  const [live, setLive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const busy = live !== null;

  useEffect(() => {
    if (!storageKey) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)));
    } catch {
      /* stockage plein : la discussion n'est simplement pas gardée */
    }
  }, [messages, storageKey]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages, live]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    const history = messages.slice(-12).map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { role: "user", content: message }]);
    setInput("");
    setError(null);
    setLive("");
    try {
      const reply = await postStream<R>(endpoint, { message, ...context(), history }, { status: () => undefined, delta: (d) => setLive((l) => (l ?? "") + d) });
      setMessages((m) => [...m, { role: "assistant", content: reply.text, reply }]);
    } catch (e) {
      setError(errText(e, "Envoi impossible."));
    } finally {
      setLive(null);
    }
  }

  return (
    <div className={cn("flex flex-col", className)}>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
        {messages.length === 0 && !busy && (
          <div className="py-4 text-center">
            <Sparkles className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden />
            <p className="mt-2 text-sm font-medium">{title}</p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">{intro}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {quick.map((q) => (
                <button key={q} type="button" onClick={() => void send(q)} className="rounded-full border px-3 py-1 text-xs hover:bg-muted">{q}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[94%] rounded-2xl px-3 py-2", m.role === "user" ? "bg-primary text-sm text-primary-foreground" : "bg-muted/60")}>
              {m.role === "user" ? <p className="whitespace-pre-wrap break-words">{m.content}</p> : renderAnswer(m.content, m.reply, (patch) => setMessages((all) => all.map((x, j) => (j === i && x.role === "assistant" ? { ...x, reply: { ...x.reply, ...patch } } : x))))}
            </div>
          </div>
        ))}
        {live && <div className="max-w-[94%] rounded-2xl bg-muted/60 px-3 py-2">{renderAnswer(live)}</div>}
        {live === "" && <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> {waiting}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div ref={end} />
      </div>
      <form className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
        <Textarea
          aria-label="Question à l'assistant"
          rows={2}
          maxLength={2000}
          value={input}
          placeholder={placeholder}
          className="min-h-0 resize-none text-sm"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(input); } }}
        />
        <Button type="submit" size="icon" className="h-9 w-9 shrink-0" disabled={busy || !input.trim()} aria-label="Envoyer">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
        </Button>
      </form>
      <p className="mt-1.5 text-[11px] text-muted-foreground">{footnote}</p>
    </div>
  );
}
