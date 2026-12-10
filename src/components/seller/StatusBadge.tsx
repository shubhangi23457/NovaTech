/** Small coloured pill used for order, seller, stock and sync states. */
export default function StatusBadge({ status }: { status: string }) {
  return <span className={`badge badge-${status.toLowerCase().replace(/\s+/g, '-')}`}>{status}</span>;
}
