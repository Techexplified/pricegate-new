import styles from "./ProtectionTypeToggle.module.css";

const PriceTagIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
    <line x1="7" y1="7" x2="7.01" y2="7" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

const BoxIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="21 16 12 21 3 16 3 8 12 3 21 8 21 16" />
    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
    <line x1="12" y1="22.08" x2="12" y2="12" />
  </svg>
);

export default function ProtectionTypeToggle({ value, onChange }) {
  return (
    <div className={styles.container}>
      <button
        type="button"
        className={`${styles.toggleButton} ${value === "price" ? styles.selected : ""}`}
        onClick={() => onChange("price")}
      >
        <span className={`${styles.radio} ${value === "price" ? styles.radioSelected : ""}`}>
          {value === "price" && <span className={styles.radioInner} />}
        </span>
        <span className={styles.icon}>
          <PriceTagIcon />
        </span>
        <span className={styles.label}>Price</span>
      </button>

      <button
        type="button"
        className={`${styles.toggleButton} ${value === "product" ? styles.selected : ""}`}
        onClick={() => onChange("product")}
      >
        <span className={`${styles.radio} ${value === "product" ? styles.radioSelected : ""}`}>
          {value === "product" && <span className={styles.radioInner} />}
        </span>
        <span className={styles.icon}>
          <BoxIcon />
        </span>
        <span className={styles.label}>Product</span>
      </button>
    </div>
  );
}
