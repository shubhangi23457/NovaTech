/** Small coloured pill used for order, seller and stock states. */
export default function StatusBadge({ status }) {
  return <span className={`badge badge-${String(status).toLowerCase().replace(/\s+/g, '-')}`}>{status}</span>;
}
