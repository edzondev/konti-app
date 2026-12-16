import { it, expect, vi, beforeEach } from "vitest";
import worker from "./index";
import type { Env } from "./db";
const { session, select } = vi.hoisted(() => ({ session: vi.fn(), select: vi.fn() }));
vi.mock("./db", () => ({
  auth: () => ({ api: { getSession: session } }),
  connect: () => ({ select }),
}));
function get(path: string) {
  return worker.fetch(new Request("https://konti.test" + path), {} as Env);
}
beforeEach(() => {
  vi.clearAllMocks();
  session.mockResolvedValue({ user: { id: "u" } });
});
it("rechaza el acceso anónimo antes de consultar comprobantes", async () => {
  session.mockResolvedValue(null);
  expect((await get("/documents")).status).toBe(401);
  expect(select).not.toHaveBeenCalled();
});
it("rechaza meses imposibles", async () => {
  expect((await get("/exports?month=2026-13")).status).toBe(400);
  expect(select).not.toHaveBeenCalled();
});
