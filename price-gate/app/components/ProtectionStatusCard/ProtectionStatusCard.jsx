import { useNavigate } from "react-router";
import Button from "../Button/Button";
import styles from "./ProtectionStatusCard.module.css";

const ShieldIcon = ({ color = "currentColor", size = 28 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

export default function ProtectionStatusCard() {
  const navigate = useNavigate();

  const handleCreateLock = () => {
    navigate("/app/lock");
  };

  return (
    <div className={styles.card}>
      <h2 className={styles.title}>Store protection status</h2>
      
      <div className={styles.body}>
        <div className={styles.shieldWrapper}>
          <div className={styles.shieldCircle}>
            <ShieldIcon color="#2F5DFF" size={28} />
          </div>
        </div>
        
        <div className={styles.infoWrapper}>
          <div className={styles.textGroup}>
            <h3 className={styles.statusTitle}>Not configured</h3>
            <p className={styles.statusDescription}>
              No active locks are currently protecting your store.
            </p>
          </div>
          <div className={styles.actionGroup}>
            <Button variant="secondary" onClick={handleCreateLock}>
              Create your first lock
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
