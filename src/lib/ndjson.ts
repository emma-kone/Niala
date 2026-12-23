import { ApiHttpError } from "@/lib/api-helpers";

/**
 * Réponse en flux de lignes JSON : les événements envoyés par `run`, puis {type:"done", ...résultat} ou {type:"error"}.
 * Si le lecteur s'en va, `run` se termine quand même ; ses envois sont ignorés. `onClose` est appelé une fois le flux terminé.
 */
export function streamJson(label: string, run: (send: (event: unknown) => void) => Promise<object>, onClose?: () => void): Response {
  const encoder = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          closed = true;
        }
      };
      try {
        send({ type: "done", ...(await run(send)) });
      } catch (err) {
        const known = err instanceof ApiHttpError;
        if (!known) console.error(`[${label}]`, err);
        send({ type: "error", error: known ? err.message : "Une erreur interne est survenue.", status: known ? err.status : 500 });
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
        onClose?.();
      }
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform" } });
}
