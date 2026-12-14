import { useState } from "react";

// A tiny editor so you can change a goal AFTER previewing and watch the stale-preview protection work.
export default function GoalEditor({ goal, onSave, disabled }) {
  const [hoursPerDay, setHoursPerDay] = useState(String(goal.hoursPerDay));
  const [deadline, setDeadline] = useState(goal.deadline.slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await onSave({ hoursPerDay: Number(hoursPerDay), deadline });
      setMessage({ ok: true, text: "Goal updated. Any existing preview is now out of date." });
    } catch (err) {
      setMessage({ ok: false, text: err.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card" onSubmit={handleSubmit} aria-label="Edit goal">
      <h3>Edit goal</h3>
      <label>
        Hours per day
        <input type="number" step="0.25" min="0.25" max="24" value={hoursPerDay} onChange={(e) => setHoursPerDay(e.target.value)} />
      </label>
      <label>
        Deadline
        <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
      </label>
      <button type="submit" disabled={saving || disabled}>{saving ? "Updating..." : "Update goal"}</button>
      {message && <p role="status" className={message.ok ? "ok" : "bad"}>{message.text}</p>}
    </form>
  );
}
