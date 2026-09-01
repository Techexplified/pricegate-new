import { useEffect, useRef } from "react";
import styles from "./DeleteLockModal.module.css";

const TrashIcon = () => (
  <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <line x1="10" y1="11" x2="10" y2="17" />
    <line x1="14" y1="11" x2="14" y2="17" />
  </svg>
);

export default function DeleteLockModal({
  isOpen,
  onCancel,
  onConfirmDelete,
}) {
  const modalContentRef = useRef(null);

  // Esc key close and body scroll lock handlers
  useEffect(() => {
    if (!isOpen) return;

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
        aria-labelledby="delete-modal-title"
      >
        {/* Circular Trash Badge Icon */}
        <div className={styles.badgeContainer}>
          <div className={styles.badge}>
            <TrashIcon />
          </div>
        </div>

        {/* Content Section */}
        <div className={styles.content}>
          <h2 id="delete-modal-title" className={styles.title}>Delete this lock?</h2>
          <p className={styles.subtitle}>This action cannot be undone.</p>
        </div>

        {/* Divider Line */}
        <hr className={styles.divider} />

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
            onClick={onConfirmDelete}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
