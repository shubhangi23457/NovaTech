export default function StatCard({ label, value, note, icon }) {
  return (
    <div className="stat-card" data-testid="stat-card">
      <span className="stat-icon" aria-hidden="true">{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
        {note && <em>{note}</em>}
      </div>
    </div>
  );
}
