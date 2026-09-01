import { useRef } from "react";
import { Link, useNavigate } from "react-router";
import ActionMenu from "../ActionMenu/ActionMenu";
import StatusBadge from "../StatusBadge/StatusBadge";
import styles from "./RecentLockRow.module.css";

const ThreeDotsIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
    <circle cx="12" cy="5" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="12" cy="19" r="2" />
  </svg>
);

function formatDate(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const year = parts[0];
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthName = months[monthIdx] || parts[1];
  return `${monthName} ${day < 10 ? "0" + day : day}, ${year}`;
}

export default function RecentLockRow({ lock, isMenuOpen, onToggleMenu }) {
  const menuAnchorRef = useRef(null);
  const navigate = useNavigate();

  const actions = [
    {
      label: "View details",
      onClick: () => navigate(`/app/lock/${lock.id}`),
    },
  ];

  // Map applies to text
  let appliesToText = "All products";
  if (lock.scope === "selected") {
    appliesToText = `Selected products (${lock.scopeData?.selectedCount || 0})`;
  }

  // Map access text
  let accessText = "Logged in customers";
  if (lock.accessType === "customer_tag") {
    accessText = `Customer tag: ${lock.accessData?.tag || ""}`;
  }

  // Map protection type label
  const protectTypeText = lock.protectionType === "price" ? "Price" : "Product";

  return (
    <tr className={styles.row}>
      <td className={styles.nameCell}>
        <Link to={`/app/lock/${lock.id}`} className={styles.lockName}>
          {lock.name}
        </Link>
      </td>
      <td className={styles.cell}>{protectTypeText}</td>
      <td className={styles.cell}>{appliesToText}</td>
      <td className={styles.cell}>{accessText}</td>
      <td className={styles.cell}>
        <StatusBadge status={lock.status} />
      </td>
      <td className={styles.cell}>
        <span className={styles.dateText}>{formatDate(lock.updatedAt)}</span>
      </td>
      <td className={styles.actionCell}>
        <div className={styles.actionMenuContainer}>
          <button
            ref={menuAnchorRef}
            type="button"
            className={`${styles.threeDotsButton} ${isMenuOpen ? styles.active : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu();
            }}
            aria-label="Actions"
          >
            <ThreeDotsIcon />
          </button>
          <ActionMenu
            isOpen={isMenuOpen}
            onClose={onToggleMenu}
            actions={actions}
            anchorRef={menuAnchorRef}
          />
        </div>
      </td>
    </tr>
  );
}
