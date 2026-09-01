import styles from "./ScopeSelector.module.css";

const GlobeIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);

const ProductsIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {/* Dashed outer border */}
    <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="3 3" />
    {/* Small solid boxes inside */}
    <rect x="7" y="7" width="4" height="4" fill="currentColor" stroke="none" />
    <rect x="13" y="7" width="4" height="4" fill="currentColor" stroke="none" />
    <rect x="7" y="13" width="4" height="4" fill="currentColor" stroke="none" />
    <rect x="13" y="13" width="4" height="4" fill="currentColor" stroke="none" />
  </svg>
);

export default function ScopeSelector({ value, onChange }) {
  return (
    <div className={styles.grid}>
      <button
        type="button"
        className={`${styles.card} ${value === "all" ? styles.selected : ""}`}
        onClick={() => onChange("all")}
      >
        <div className={styles.iconWrapper}>
          <GlobeIcon />
        </div>
        <div className={styles.textWrapper}>
          <h4 className={styles.title}>All products</h4>
          <p className={styles.description}>Applies to all current and future products.</p>
        </div>
      </button>

      <button
        type="button"
        className={`${styles.card} ${value === "selected" ? styles.selected : ""}`}
        onClick={() => onChange("selected")}
      >
        <div className={styles.iconWrapper}>
          <ProductsIcon />
        </div>
        <div className={styles.textWrapper}>
          <h4 className={styles.title}>Selected products</h4>
          <p className={styles.description}>Choose specific products.</p>
        </div>
      </button>
    </div>
  );
}
