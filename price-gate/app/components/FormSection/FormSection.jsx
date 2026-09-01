import styles from "./FormSection.module.css";

export default function FormSection({
  label,
  helperText,
  children,
  showDivider = true,
}) {
  return (
    <div className={`${styles.section} ${showDivider ? styles.divider : ""}`}>
      <div className={styles.metaColumn}>
        <h3 className={styles.label}>{label}</h3>
        {helperText && <p className={styles.helperText}>{helperText}</p>}
      </div>
      <div className={styles.contentColumn}>
        {children}
      </div>
    </div>
  );
}
