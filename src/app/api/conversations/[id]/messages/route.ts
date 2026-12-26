import { after } from "next/server";
import { requireUser } from "@/server/core/auth";
import { handle, limit, readJson } from "@/server/core/api-helpers";
import { streamJson } from "@/server/core/ndjson";
import { messageSchema, sendMessage, takeLastTurn, type ChatImage } from "@/server/services/chat/chat";
import { beginTurn, stopTurn } from "@/server/services/chat/turns";

// Un tour de chat peut enchaîner plusieurs recherches et appels au modèle.
export const maxDuration = 120;

/** Interrompt la génération en cours de cette conversation. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    return { stopped: stopTurn((await ctx.params).id, user.id) };
  });
}

/**
 * Par défaut, réponse JSON classique. Avec l'en-tête `Accept: application/x-ndjson`, la réponse est un flux de lignes JSON
 * ({type:"status"|"delta"}… puis {type:"done", ...} ou {type:"error"}) : l'étudiant voit le texte se rédiger.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(req.headers.get("accept") ?? "").includes("application/x-ndjson")) {
    return handle(async () => {
      const user = await requireUser();
      limit(`chat:${user.id}`, 20, 60_000);
      const { content, web, documentIds, regenerate, images } = messageSchema.parse(await readJson<unknown>(req));
      const id = (await ctx.params).id;
      return sendMessage(user.id, id, regenerate ? await takeLastTurn(user.id, id) : content, { web, documentIds, images, defer: after });
    });
  }

  // Authentification, limite et validation répondent AVANT d'ouvrir le flux, avec leur vrai code HTTP.
  let prepared: { userId: string; id: string; content: string; web?: boolean; documentIds?: string[]; images?: ChatImage[] };
  try {
    const user = await requireUser();
    limit(`chat:${user.id}`, 20, 60_000);
    const { content, web, documentIds, regenerate, images } = messageSchema.parse(await readJson<unknown>(req));
    const id = (await ctx.params).id;
    prepared = { userId: user.id, id, content: regenerate ? await takeLastTurn(user.id, id) : content, web, documentIds, images };
  } catch (err) {
    return handle(async () => {
      throw err;
    });
  }

  // `after` doit être appelé dans la requête : les tâches sont collectées pendant le flux et lancées une fois celui-ci terminé.
  const tasks: (() => Promise<unknown>)[] = [];
  let finished!: () => void;
  const streamClosed = new Promise<void>((resolve) => (finished = resolve));
  after(async () => {
    await streamClosed;
    await Promise.allSettled(tasks.map((t) => t()));
  });

  const { userId, id, content, ...options } = prepared;
  return streamJson("chat stream", async (send) => {
    const turn = beginTurn(id, userId);
    try {
      // Si l'étudiant quitte la page, la réponse se termine quand même et reste dans la conversation ; seul « Arrêter » l'interrompt.
      return await sendMessage(userId, id, content, { ...options, signal: turn.signal, emit: send, defer: (t) => void tasks.push(t) });
    } finally {
      turn.end();
    }
  }, finished);
}
