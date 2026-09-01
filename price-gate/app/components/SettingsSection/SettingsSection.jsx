import styles from "./SettingsSection.module.css";

export default function SettingsSection({ title, description, children, isDanger = false }) {
  return (
    <section className={styles.card}>
      <div className={styles.labelArea}>
        <h2 className={`${styles.title} ${isDanger ? styles.titleDanger : ""}`}>{title}</h2>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      <div className={styles.contentArea}>
        {children}
      </div>
    </section>
  );
}
