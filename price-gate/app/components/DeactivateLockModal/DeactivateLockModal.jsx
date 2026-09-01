import { useEffect, useRef } from "react";
import styles from "./DeactivateLockModal.module.css";

const PauseIcon = () => (
  <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <line x1="10" y1="15" x2="10" y2="9" />
    <line x1="14" y1="15" x2="14" y2="9" />
  </svg>
);

const CloseIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const TagIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
    <line x1="7" y1="7" x2="7.01" y2="7" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

const WarningIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" strokeWidth="2" />
  </svg>
);

export default function DeactivateLockModal({
  isOpen,
  lockName,
  lockDescription,
  onCancel,
  onConfirmDeactivate,
}) {
  const modalContentRef = useRef(null);

  // Esc key close and body scroll lock handlers
  useEffect(() => {
    if (!isOpen) return;

    // Save current overflow style of body
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onCancel();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className={styles.backdrop}
      onClick={onCancel}
      role="presentation"
    >
      <div
        className={styles.modal}
        onClick={(e) => e.stopPropagation()}
        ref={modalContentRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="deactivate-modal-title"
      >
        {/* Close button X */}
        <button
          type="button"
          className={styles.closeButton}
          onClick={onCancel}
          aria-label="Close modal"
        >
          <CloseIcon />
        </button>

        {/* Circular Badge Icon */}
        <div className={styles.badgeContainer}>
          <div className={styles.badge}>
            <PauseIcon />
          </div>
        </div>

        {/* Header Title */}
        <div className={styles.header}>
          <h2 id="deactivate-modal-title" className={styles.title}>Deactivate lock?</h2>
          <p className={styles.subtitle}>You are about to deactivate the following lock:</p>
        </div>

        {/* Lock Details Card */}
        <div className={styles.lockCard}>
          <div className={styles.lockIconWrapper}>
            <TagIcon />
          </div>
          <div className={styles.lockDetails}>
            <span className={styles.lockName}>{lockName}</span>
            {lockDescription && (
              <span className={styles.lockDescription}>{lockDescription}</span>
            )}
          </div>
        </div>

        {/* Warning Banner */}
        <div className={styles.warningBanner}>
          <div className={styles.warningIconWrapper}>
            <WarningIcon />
          </div>
          <p className={styles.warningText}>
            This lock will stop being enforced on your storefront. The lock configuration will remain saved and you can reactivate it anytime.
          </p>
        </div>

        {/* Footer buttons */}
        <div className={styles.footer}>
          <button
            type="button"
            className={styles.cancelButton}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className={styles.confirmButton}
            onClick={() => {
              console.log("Deactivate lock:", lockName);
              onConfirmDeactivate();
            }}
          >
            Deactivate lock
          </button>
        </div>
      </div>
    </div>
  );
}
