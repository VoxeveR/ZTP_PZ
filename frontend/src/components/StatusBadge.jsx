const LABELS = {
  PENDING: 'Oczekujące',
  COMPLETED: 'Zakończone',
  CANCELLED: 'Anulowane',
};

/** Order status with its own color (CSS class status-pending / status-completed / status-cancelled). */
function StatusBadge({ status }) {
  return (
    <span className={`status-badge status-${status.toLowerCase()}`} title={status}>
      {LABELS[status] ?? status}
    </span>
  );
}

export default StatusBadge;
