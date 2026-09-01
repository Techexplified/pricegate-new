import styles from "./ToggleSwitch.module.css";

export default function ToggleSwitch({ checked, onChange, id, disabled = false }) {
  return (
    <label className={`${styles.switch} ${disabled ? styles.disabled : ""}`}>
      <input
        type="checkbox"
        id={id}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        className={styles.input}
      />
      <span className={styles.slider} />
    </label>
  );
}
