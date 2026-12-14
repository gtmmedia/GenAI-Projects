import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { previewPlan, confirmPlan, listGoals, updateGoal, listPlans, ApiError } from "./studyApi.js";

const reply = (status, body) => Promise.resolve({ ok: status < 400, status, json: async () => body });
let fetchMock;
beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => vi.unstubAllGlobals());

describe("studyApi", () => {
  test("previewPlan sends ONLY the goal id (never hours or a deadline)", async () => {
    fetchMock.mockReturnValue(reply(200, { days: 5 }));
    await previewPlan("g1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/plans/preview");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ goalId: "g1" });
  });

  test("confirmPlan sends goalId, goalVersion and the approved text", async () => {
    fetchMock.mockReturnValue(reply(201, { _id: "p1" }));
    await confirmPlan({ goalId: "g1", goalVersion: "v", generatedPlan: "text" });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/plans/confirm");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ goalId: "g1", goalVersion: "v", generatedPlan: "text" });
  });

  test("other calls use the right method and URL", async () => {
    fetchMock.mockReturnValue(reply(200, []));
    await listGoals();
    await updateGoal("g1", { hoursPerDay: 2 });
    await listPlans("g 1");
    expect(fetchMock.mock.calls.map(([u, i]) => `${i.method} ${u}`)).toEqual(["GET /api/goals", "PATCH /api/goals/g1", "GET /api/plans?goalId=g%201"]);
  });

  test.each([[400, "bad input"], [404, "Goal not found."], [409, "stale"], [502, "ai down"], [500, "db"]])(
    "HTTP %i becomes an ApiError that keeps the status and the server's message",
    async (status, message) => {
      fetchMock.mockReturnValue(reply(status, { error: message, details: ["d"] }));
      await expect(previewPlan("g1")).rejects.toMatchObject({ name: "ApiError", status, message, details: ["d"] });
    }
  );

  test("a network failure becomes ApiError status 0 with a readable message", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const err = await previewPlan("g1").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
    expect(err.message).toMatch(/Cannot reach the server/);
  });

  test("an error response with a non-JSON body still produces a sensible ApiError", async () => {
    fetchMock.mockReturnValue(Promise.resolve({ ok: false, status: 500, json: async () => { throw new Error("not json"); } }));
    await expect(previewPlan("g1")).rejects.toMatchObject({ status: 500, message: "Request failed (500)." });
  });
});
