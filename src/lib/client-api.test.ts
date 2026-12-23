import { afterEach, expect, it, vi } from "vitest";
import { api } from "./client-api";

afterEach(() => vi.unstubAllGlobals());

it("request transmet keepalive, la méthode et le corps", async () => {
  const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
  await api.request("PATCH", "/api/labs/1", { content: "x" }, true);
  expect(fetchMock).toHaveBeenCalledWith("/api/labs/1", expect.objectContaining({ method: "PATCH", body: '{"content":"x"}', keepalive: true, credentials: "same-origin" }));
});

it("un enregistrement refusé à la fermeture est signalé comme une erreur", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ error: "Refusé" }, { status: 409 }));
  await expect(api.request("PUT", "/api/maps/1", {}, true)).rejects.toMatchObject({ message: "Refusé", status: 409 });
});
