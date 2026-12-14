export default function GoalSummary({ goal }) {
  return (
    <section className="card" aria-label="Selected goal">
      <h2>{goal.title}</h2>
      <dl className="facts">
        <dt>Topics</dt><dd>{goal.topics.join(", ")}</dd>
        <dt>Level</dt><dd>{goal.proficiency}</dd>
        <dt>Deadline</dt><dd>{goal.deadline.slice(0, 10)} (UTC)</dd>
        <dt>Study time</dt><dd>{goal.hoursPerDay} hours per day</dd>
      </dl>
      <p className="hint">The server counts the days and hours from this saved goal. You cannot change them from the preview.</p>
    </section>
  );
}
