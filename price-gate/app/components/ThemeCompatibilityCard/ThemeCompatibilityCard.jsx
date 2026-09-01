import styles from "./ThemeCompatibilityCard.module.css";
import Button from "../Button/Button";

const CheckCircleIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={styles.checkIcon}>
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export default function ThemeCompatibilityCard({ themeName, themeVersion, onCheckAgain }) {
  return (
    <div className={styles.card}>
      <div className={styles.leftContainer}>
        <div className={styles.badge}>
          <CheckCircleIcon />
        </div>
        <div className={styles.textContainer}>
          <div className={styles.title}>Compatible with your theme</div>
          <div className={styles.versionInfo}>{themeName} (Version {themeVersion})</div>
        </div>
      </div>
      <Button variant="secondary" onClick={onCheckAgain} className={styles.checkButton}>
        Check again
      </Button>
    </div>
  );
}
