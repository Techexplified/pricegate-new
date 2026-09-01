import styles from "./StatusBadge.module.css";

export default function StatusBadge({ status = "DRAFT" }) {
  const normalizedStatus = status.toUpperCase();
  let statusClass = styles.draft;
  let label = status;

  if (normalizedStatus === "ACTIVE") {
    statusClass = styles.active;
    label = "Active";
  } else if (normalizedStatus === "DRAFT") {
    statusClass = styles.draft;
    label = "Draft";
  } else if (normalizedStatus === "INACTIVE") {
    statusClass = styles.inactive;
    label = "Inactive";
  } else if (normalizedStatus === "ARCHIVED") {
    statusClass = styles.archived;
    label = "Archived";
  }

  return (
    <span className={`${styles.badge} ${statusClass}`}>
      <span className={styles.dot} />
      <span className={styles.label}>{label}</span>
    </span>
  );
}
