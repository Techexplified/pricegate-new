import styles from "./MetricCard.module.css";

export default function MetricCard({
  icon,
  title,
  value,
  subtext,
  badgeColor = "blue", // "blue" | "purple" | "teal" | "orange"
  onClick,
  isClickable = false,
}) {
  const cardClass = `${styles.card} ${isClickable ? styles.clickable : ""}`;
  const badgeClass = `${styles.badge} ${styles[badgeColor]}`;

  const content = (
    <>
      <div className={badgeClass}>
        {icon}
      </div>
      <div className={styles.details}>
        <span className={styles.title}>{title}</span>
        <span className={styles.value}>{value}</span>
        <span className={styles.subtext}>{subtext}</span>
      </div>
    </>
  );

  if (isClickable && onClick) {
    return (
      <button
        type="button"
        className={cardClass}
        onClick={onClick}
        aria-label={`View details for ${title}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div className={cardClass}>
      {content}
    </div>
  );
}
