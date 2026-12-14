import { describe, test, expect, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PlansPage from "./PlansPage.jsx";
import { ApiError } from "../api/studyApi.js";

const goal = { _id: "g1", title: "React Fundamentals", topics: ["Hooks", "Routing", "Redux"], deadline: "2026-12-17T00:00:00.000Z", hoursPerDay: 1.5, proficiency: "Beginner", updatedAt: "2026-12-13T10:00:00.000Z" };
const goal2 = { ...goal, _id: "g2", title: "Node Basics", topics: ["Express"] };
const previewData = { goalId: "g1", days: 5, availableHours: 7.5, goalVersion: goal.updatedAt, generatedPlan: "Day 1 (2026-12-13) - Hooks\n- practice (45 min)" };
const savedPlan = { _id: "p1", goalId: "g1", generatedPlan: previewData.generatedPlan, source: "ai", createdAt: "2026-12-13T10:05:00.000Z" };

function makeApi(overrides = {}) {
  return {
    listGoals: vi.fn().mockResolvedValue([goal]),
    listPlans: vi.fn().mockResolvedValue([]),
    previewPlan: vi.fn().mockResolvedValue(previewData),
    confirmPlan: vi.fn().mockResolvedValue(savedPlan),
    updateGoal: vi.fn(),
    ...overrides,
  };
}
const deferred = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };

async function setup(apiOverrides) {
  const api = makeApi(apiOverrides);
  const user = userEvent.setup();
  render(<PlansPage api={api} />);
  await screen.findByRole("heading", { name: "React Fundamentals" });
  return { api, user };
}
const previewBtn = () => screen.getByRole("button", { name: /preview plan/i });
const saveBtn = () => screen.getByRole("button", { name: /save this plan/i });
const regenBtn = () => screen.getByRole("button", { name: /regenerate/i });
async function openPreview(user) { await user.click(previewBtn()); await screen.findByLabelText(/study plan draft/i); }

describe("PlansPage", () => {
  test("shows the goal details from the server", async () => {
    await setup();
    expect(screen.getByText("Hooks, Routing, Redux")).toBeInTheDocument();
    expect(screen.getByText(/1\.5 hours per day/)).toBeInTheDocument();
    expect(screen.getByText(/2026-12-17/)).toBeInTheDocument();
  });

  test("PREVIEW: calls previewPlan with the goal id ONLY, shows days / hours / editable draft, and does NOT save", async () => {
    const { api, user } = await setup();
    await openPreview(user);
    expect(api.previewPlan).toHaveBeenCalledTimes(1);
    expect(api.previewPlan).toHaveBeenCalledWith("g1");
    expect(screen.getByText(/5 days · 7\.5 study hours/)).toBeInTheDocument();
    expect(screen.getByLabelText(/study plan draft/i)).toHaveValue(previewData.generatedPlan);
    expect(screen.getByText(/nothing is saved until/i)).toBeInTheDocument();
    expect(api.confirmPlan).not.toHaveBeenCalled();
  });

  test("LOADING: the button is disabled and says 'Generating...' while the request is in flight", async () => {
    const d = deferred();
    const { user } = await setup({ previewPlan: vi.fn().mockReturnValue(d.promise) });
    await user.click(previewBtn());
    expect(screen.getByRole("button", { name: /generating/i })).toBeDisabled();
    d.resolve(previewData);
    await screen.findByLabelText(/study plan draft/i);
    expect(screen.queryByRole("button", { name: /generating/i })).not.toBeInTheDocument();
  });

  test("REGENERATE: asks the server again and NEVER saves; the new text replaces the draft", async () => {
    const api = makeApi({ previewPlan: vi.fn().mockResolvedValueOnce(previewData).mockResolvedValueOnce({ ...previewData, generatedPlan: "A DIFFERENT PLAN" }) });
    const user = userEvent.setup();
    render(<PlansPage api={api} />);
    await screen.findByRole("heading", { name: "React Fundamentals" });
    await openPreview(user);
    await user.click(regenBtn());
    await waitFor(() => expect(screen.getByLabelText(/study plan draft/i)).toHaveValue("A DIFFERENT PLAN"));
    expect(api.previewPlan).toHaveBeenCalledTimes(2);
    expect(api.confirmPlan).not.toHaveBeenCalled();
  });

  test("CONFIRM: sends goalId, the preview's goalVersion and the student's EDITED text; then shows saved + refreshes the list", async () => {
    const { api, user } = await setup();
    await openPreview(user);
    const box = screen.getByLabelText(/study plan draft/i);
    await user.clear(box);
    await user.type(box, "My edited plan");
    await user.click(saveBtn());
    await screen.findByText(/plan saved/i);
    expect(api.confirmPlan).toHaveBeenCalledTimes(1);
    expect(api.confirmPlan).toHaveBeenCalledWith({ goalId: "g1", goalVersion: goal.updatedAt, generatedPlan: "My edited plan" });
    await waitFor(() => expect(api.listPlans).toHaveBeenCalledTimes(2)); // once on load, once after saving
    expect(screen.queryByLabelText(/study plan draft/i)).not.toBeInTheDocument(); // the preview is closed after saving
  });

  test("DOUBLE CLICK on Save sends ONE confirmation", async () => {
    const d = deferred();
    const { api, user } = await setup({ confirmPlan: vi.fn().mockReturnValue(d.promise) });
    await openPreview(user);
    await user.dblClick(saveBtn());
    expect(api.confirmPlan).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /saving/i })).toBeDisabled();
    d.resolve(savedPlan);
    await screen.findByText(/plan saved/i);
  });

  test("Save is disabled for a blank draft, and for a draft over 50,000 characters (with a counter)", async () => {
    const { user } = await setup();
    await openPreview(user);
    const box = screen.getByLabelText(/study plan draft/i);
    await user.clear(box);
    expect(saveBtn()).toBeDisabled();
    fireEvent.change(box, { target: { value: "a".repeat(50_001) } });
    expect(saveBtn()).toBeDisabled();
    expect(screen.getByText(/50,001 \/ 50,000/)).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "a".repeat(50_000) } });
    expect(saveBtn()).toBeEnabled();
  });

  test("409 on confirm: shows the stale message and blocks Save; a fresh preview unblocks it", async () => {
    const api = makeApi({
      confirmPlan: vi.fn().mockRejectedValue(new ApiError(409, "stale")),
      previewPlan: vi.fn().mockResolvedValueOnce(previewData).mockResolvedValueOnce({ ...previewData, goalVersion: "2026-12-13T11:00:00.000Z" }),
    });
    const user = userEvent.setup();
    render(<PlansPage api={api} />);
    await screen.findByRole("heading", { name: "React Fundamentals" });
    await openPreview(user);
    await user.click(saveBtn());
    expect((await screen.findAllByRole("alert")).some((a) => /generate a new preview/i.test(a.textContent))).toBe(true);
    expect(saveBtn()).toBeDisabled();
    expect(regenBtn()).toBeEnabled();

    await user.click(regenBtn());
    await waitFor(() => expect(saveBtn()).toBeEnabled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("EDITING THE GOAL after a preview blocks Save right away (no need to wait for a 409)", async () => {
    const updateGoal = vi.fn().mockResolvedValue({ ...goal, hoursPerDay: 3, updatedAt: "2026-12-13T10:30:00.000Z" });
    const { user } = await setup({ updateGoal });
    await openPreview(user);
    expect(saveBtn()).toBeEnabled();

    const hours = screen.getByLabelText(/hours per day/i);
    await user.clear(hours);
    await user.type(hours, "3");
    await user.click(screen.getByRole("button", { name: /update goal/i }));

    await waitFor(() => expect(saveBtn()).toBeDisabled());
    expect(screen.getByRole("alert")).toHaveTextContent(/goal was changed after the preview/i);
    expect(updateGoal).toHaveBeenCalledWith("g1", { hoursPerDay: 3, deadline: "2026-12-17" });
  });

  test("saving a goal with UNCHANGED values keeps the preview valid", async () => {
    const updateGoal = vi.fn().mockResolvedValue({ ...goal }); // same updatedAt: the server saw no change
    const { user } = await setup({ updateGoal });
    await openPreview(user);
    await user.click(screen.getByRole("button", { name: /update goal/i }));
    await screen.findByText(/goal updated/i);
    expect(saveBtn()).toBeEnabled();
  });

  test.each([
    [400, "The goal's deadline has already passed. Update the deadline to generate a plan.", /deadline has already passed/],
    [404, "Goal not found.", /could not be found/],
    [502, "The AI service is unavailable.", /AI service had a problem\. Nothing was saved/],
    [0, "Cannot reach the server. Check that it is running.", /Cannot reach the server/],
  ])("PREVIEW error %i shows a clear alert and no preview", async (status, message, expected) => {
    const { user } = await setup({ previewPlan: vi.fn().mockRejectedValue(new ApiError(status, message)) });
    await user.click(previewBtn());
    expect(await screen.findByRole("alert")).toHaveTextContent(expected);
    expect(screen.queryByLabelText(/study plan draft/i)).not.toBeInTheDocument();
    expect(previewBtn()).toBeEnabled(); // the student can try again
  });

  test("a failed REGENERATE keeps the draft the student already had", async () => {
    const api = makeApi({ previewPlan: vi.fn().mockResolvedValueOnce(previewData).mockRejectedValueOnce(new ApiError(502, "down")) });
    const user = userEvent.setup();
    render(<PlansPage api={api} />);
    await screen.findByRole("heading", { name: "React Fundamentals" });
    await openPreview(user);
    await user.click(regenBtn());
    expect(await screen.findByRole("alert")).toHaveTextContent(/AI service had a problem/);
    expect(screen.getByLabelText(/study plan draft/i)).toHaveValue(previewData.generatedPlan);
    expect(saveBtn()).toBeEnabled();
  });

  test("a failed CONFIRM (500) keeps the draft and lets the student try again", async () => {
    const { user } = await setup({ confirmPlan: vi.fn().mockRejectedValue(new ApiError(500, "db")) });
    await openPreview(user);
    await user.click(saveBtn());
    expect(await screen.findByRole("alert")).toHaveTextContent(/went wrong on the server/i);
    expect(screen.getByLabelText(/study plan draft/i)).toHaveValue(previewData.generatedPlan);
    expect(saveBtn()).toBeEnabled();
  });

  test("server warnings about the plan are shown to the student", async () => {
    const { user } = await setup({ previewPlan: vi.fn().mockResolvedValue({ ...previewData, warnings: ["The plan does not have a heading for day(s) 4, 5 of the 5-day schedule. Check it before saving."] }) });
    await openPreview(user);
    expect(screen.getByRole("note")).toHaveTextContent(/day\(s\) 4, 5/);
  });

  test("SWITCHING GOAL clears the preview and loads that goal's own saved plans", async () => {
    const listPlans = vi.fn().mockImplementation(async (id) => (id === "g2" ? [{ ...savedPlan, _id: "p9", goalId: "g2" }] : []));
    const { user } = await setup({ listGoals: vi.fn().mockResolvedValue([goal, goal2]), listPlans });
    await openPreview(user);
    await user.selectOptions(screen.getByLabelText(/study goal/i), "g2");
    await screen.findByRole("heading", { name: "Node Basics" });
    expect(screen.queryByLabelText(/study plan draft/i)).not.toBeInTheDocument();
    expect(previewBtn()).toBeEnabled();
    expect(await screen.findByText(/saved plans \(1\)/i)).toBeInTheDocument();
    expect(listPlans).toHaveBeenCalledWith("g2");
  });

  test("the goal picker is disabled while a request is running (no switching mid-flight)", async () => {
    const d = deferred();
    const { user } = await setup({ listGoals: vi.fn().mockResolvedValue([goal, goal2]), previewPlan: vi.fn().mockReturnValue(d.promise) });
    await user.click(previewBtn());
    expect(screen.getByLabelText(/study goal/i)).toBeDisabled();
    d.resolve(previewData);
    await screen.findByLabelText(/study plan draft/i);
    expect(screen.getByLabelText(/study goal/i)).toBeEnabled();
  });

  test("EMPTY state: no goals -> tells the student how to create the sample goal", async () => {
    render(<PlansPage api={makeApi({ listGoals: vi.fn().mockResolvedValue([]) })} />);
    expect(await screen.findByText(/npm run seed/)).toBeInTheDocument();
  });

  test("a failure to load goals shows an error instead of a blank page", async () => {
    render(<PlansPage api={makeApi({ listGoals: vi.fn().mockRejectedValue(new ApiError(0, "Cannot reach the server. Check that it is running.")) })} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/Cannot reach the server/);
  });

  test("saved plans are listed with their source", async () => {
    await setup({ listPlans: vi.fn().mockResolvedValue([savedPlan]) });
    expect(await screen.findByText(/saved plans \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText("ai")).toBeInTheDocument();
  });
});
