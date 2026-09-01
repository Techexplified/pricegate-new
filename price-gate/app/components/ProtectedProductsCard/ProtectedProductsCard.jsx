import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router";
import MetricCard from "../MetricCard/MetricCard";
import styles from "./ProtectedProductsCard.module.css";

const PackageIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="21 16 12 21 3 16 3 8 12 3 21 8 21 16" />
    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
    <line x1="12" y1="22.08" x2="12" y2="12" />
  </svg>
);

export default function ProtectedProductsCard({ isAll, count, totalProducts }) {
  const [isOpen, setIsOpen] = useState(false);
  const modalRef = useRef(null);
  const navigate = useNavigate();

  // Listen for Escape key to close the modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleOpen = () => setIsOpen(true);
  const handleClose = () => setIsOpen(false);

  // Compute values for standard MetricCard rendering
  let metricValue = "None";
  let subtext = "No products currently protected";

  if (isAll) {
    metricValue = "All";
    subtext = "Across your store";
  } else if (count > 0) {
    metricValue = String(count);
    subtext = `Out of ${totalProducts} total products`;
  }

  const handleCreateLock = () => {
    setIsOpen(false);
    navigate("/app/lock");
  };

  return (
    <>
      <MetricCard
        icon={<PackageIcon />}
        title="Protected products"
        value={metricValue}
        subtext={subtext}
        badgeColor="teal"
        onClick={handleOpen}
        isClickable={true}
      />

      {isOpen && (
        <div 
          className={styles.modalOverlay} 
          onClick={handleClose}
          role="presentation"
        >
          <div 
            className={styles.modalContent} 
            onClick={(e) => e.stopPropagation()}
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <div className={styles.modalHeader}>
              <div className={styles.iconBadge}>
                <PackageIcon />
              </div>
              <h3 id="modal-title" className={styles.modalTitle}>Protected Products</h3>
            </div>

            <div className={styles.modalBody}>
              {isAll ? (
                <p>
                  All <strong>{totalProducts}</strong> products in your store are protected by active locks.
                </p>
              ) : count > 0 ? (
                <div>
                  <p>
                    There are <strong>{count}</strong> products protected out of <strong>{totalProducts}</strong> total products in your store.
                  </p>
                  <p className={styles.mutedText}>
                    These are protected via selected scope settings in your active locks.
                  </p>
                </div>
              ) : (
                <p>
                  No products are currently protected. Create a lock to get started.
                </p>
              )}
            </div>

            <div className={styles.modalFooter}>
              {!isAll && count > 0 && (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => alert("This would navigate to a filtered products view in the future.")}
                >
                  View protected products
                </button>
              )}
              {(!isAll && count === 0) ? (
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={handleCreateLock}
                >
                  Create first lock
                </button>
              ) : (
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={handleClose}
                >
                  Done
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
