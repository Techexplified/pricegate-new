import { useEffect, useRef } from "react";
import styles from "./ActionMenu.module.css";

export default function ActionMenu({ isOpen, onClose, actions, anchorRef }) {
  const menuRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event) {
      if (anchorRef && anchorRef.current && anchorRef.current.contains(event.target)) {
        return;
      }
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        onClose();
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose, anchorRef]);

  if (!isOpen) return null;

  return (
    <div className={styles.dropdown} ref={menuRef}>
      <ul className={styles.menuList}>
        {actions.map((action, idx) => (
          <li key={idx} className={styles.menuItemWrapper}>
            <button
              type="button"
              className={`${styles.menuItem} ${action.variant === "danger" ? styles.danger : ""}`}
              onClick={() => {
                action.onClick();
                onClose();
              }}
            >
              {action.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
