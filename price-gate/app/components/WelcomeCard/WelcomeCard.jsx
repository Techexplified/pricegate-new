import { useNavigate } from "react-router";
import Button from "../Button/Button";
import styles from "./WelcomeCard.module.css";

// SVG Icons inside components
const PlusIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const LockIcon = ({ color = "currentColor", size = 20 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const PeopleIcon = ({ color = "currentColor", size = 20 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const CartIcon = ({ color = "currentColor", size = 20 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="21" r="1" />
    <circle cx="20" cy="21" r="1" />
    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
  </svg>
);

export default function WelcomeCard() {
  const navigate = useNavigate();

  const handleCreateLock = () => {
    console.log("Create first lock clicked");
    navigate("/app/lock");
  };

  return (
    <div className={styles.card}>
      <div className={styles.content}>
        <h1 className={styles.title}>Welcome to Price Gate 👋</h1>
        <p className={styles.subtitle}>
          Control who can see prices, products and purchase from your store.
        </p>
        <Button
          variant="primary"
          onClick={handleCreateLock}
          icon={<PlusIcon />}
          className={styles.ctaButton}
        >
          Create your first lock
        </Button>
      </div>

      <div className={styles.illustrationWrapper}>
        <div className={styles.illustrationContainer}>
          {/* Connection lines using SVG */}
          <svg className={styles.connections} viewBox="0 0 300 200" fill="none">
            <path
              d="M60 40 C 90 40, 100 80, 110 80"
              stroke="#D1D5DB"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />
            <path
              d="M50 140 C 80 140, 90 110, 110 110"
              stroke="#D1D5DB"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />
            <path
              d="M250 110 C 220 110, 210 100, 200 95"
              stroke="#D1D5DB"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />
          </svg>

          {/* Floating Badges */}
          <div className={`${styles.badge} ${styles.badgePurple}`}>
            <PeopleIcon color="#7C3AED" size={20} />
          </div>
          <div className={`${styles.badge} ${styles.badgeBlue}`}>
            <LockIcon color="#2F5DFF" size={20} />
          </div>
          <div className={`${styles.badge} ${styles.badgeCart}`}>
            <CartIcon color="#1F2937" size={20} />
          </div>

          {/* Mock Browser Window */}
          <div className={styles.browser}>
            <div className={styles.browserHeader}>
              <div className={styles.dot}></div>
              <div className={styles.dot}></div>
              <div className={styles.dot}></div>
            </div>
            <div className={styles.browserBody}>
              <div className={styles.browserMainGrid}>
                {/* Left side: Large blue price tag lock */}
                <div className={styles.priceTagWrapper}>
                  <div className={styles.priceTag}>
                    <div className={styles.tagHole}></div>
                    <div className={styles.tagLock}>
                      <LockIcon color="#FFFFFF" size={32} />
                    </div>
                  </div>
                </div>

                {/* Right side: Mock product lines */}
                <div className={styles.mockContent}>
                  <div className={styles.lineHeader}></div>
                  <div className={styles.lineText}></div>
                  <div className={styles.lineTextShort}></div>
                  <div className={styles.lineGroup}>
                    <div className={styles.lineButton}></div>
                    <div className={styles.lineButton}></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Plant illustrations (SVG shapes) at bottom */}
          <div className={styles.plants}>
            <svg viewBox="0 0 100 40" className={styles.plantLeft}>
              <path d="M0,40 Q20,10 40,40 Q60,15 80,40" fill="rgba(47, 93, 255, 0.08)" />
              <path d="M10,40 Q35,5 50,40" fill="rgba(124, 58, 237, 0.08)" />
            </svg>
            <svg viewBox="0 0 100 40" className={styles.plantRight}>
              <path d="M20,40 Q40,10 60,40 Q80,15 100,40" fill="rgba(47, 93, 255, 0.08)" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
