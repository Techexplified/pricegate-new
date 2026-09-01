import styles from "./FeatureCard.module.css";

export default function FeatureCard({ icon, title, description, accentColor = "green" }) {
  const badgeClass = `${styles.badge} ${styles[accentColor]}`;

  return (
    <div className={styles.card}>
      <div className={badgeClass}>
        {icon}
      </div>
      <div className={styles.info}>
        <h3 className={styles.title}>{title}</h3>
        <p className={styles.description}>{description}</p>
      </div>
    </div>
  );
}
