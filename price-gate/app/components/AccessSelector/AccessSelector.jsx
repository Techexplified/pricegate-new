import styles from "./AccessSelector.module.css";

const PeopleIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const TagIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
    <line x1="7" y1="7" x2="7.01" y2="7" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

export default function AccessSelector({ value, onChange }) {
  return (
    <div className={styles.container}>
      <button
        type="button"
        className={`${styles.toggleButton} ${value === "logged_in" ? styles.selected : ""}`}
        onClick={() => onChange("logged_in")}
      >
        <span className={`${styles.radio} ${value === "logged_in" ? styles.radioSelected : ""}`}>
          {value === "logged_in" && <span className={styles.radioInner} />}
        </span>
        <span className={styles.icon}>
          <PeopleIcon />
        </span>
        <span className={styles.label}>Logged-in customers</span>
      </button>

      <button
        type="button"
        className={`${styles.toggleButton} ${value === "customer_tag" ? styles.selected : ""}`}
        onClick={() => onChange("customer_tag")}
      >
        <span className={`${styles.radio} ${value === "customer_tag" ? styles.radioSelected : ""}`}>
          {value === "customer_tag" && <span className={styles.radioInner} />}
        </span>
        <span className={styles.icon}>
          <TagIcon />
        </span>
        <span className={styles.label}>Customer tag</span>
      </button>
    </div>
  );
}
