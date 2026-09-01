import { useRef } from "react";
import { Link } from "react-router";
import ActionMenu from "../ActionMenu/ActionMenu";
import StatusBadge from "../StatusBadge/StatusBadge";
import styles from "./LockRow.module.css";

const PriceTagIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.tagIcon}>
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
    <line x1="7" y1="7" x2="7.01" y2="7" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

const PackageIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={styles.tagIcon}>
    <polyline points="21 16 12 21 3 16 3 8 12 3 21 8 21 16" />
    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
    <line x1="12" y1="22.08" x2="12" y2="12" />
  </svg>
);

const GlobeIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.columnIcon}>
    <circle cx="12" cy="12" r="10" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);

const DottedSquareIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="3 3" className={styles.columnIcon}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
  </svg>
);

const PeopleIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.columnIcon}>
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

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
  const formattedDay = day < 10 ? "0" + day : day;
  return `${monthName} ${formattedDay}, ${year}`;
}

export default function LockRow({ lock, isMenuOpen, onToggleMenu, onAction }) {
  const menuAnchorRef = useRef(null);

  const actions = [
    {
      label: "Edit lock",
      onClick: () => onAction("edit", lock.id),
    },
    {
      label: "Deactivate lock",
      onClick: () => onAction("deactivate", lock.id),
    },
    {
      label: "Delete lock",
      variant: "danger",
      onClick: () => onAction("delete", lock.id),
    },
  ];

  return (
    <tr className={styles.row}>
      <td className={styles.cell}>
        <div className={styles.nameContainer}>
          <Link
            to={`/app/lock/${lock.id}`}
            className={styles.lockName}
          >
            {lock.name}
          </Link>
          <span className={styles.lockDescription}>{lock.description}</span>
        </div>
      </td>

      <td className={styles.cell}>
        {lock.protectionType === "price" ? (
          <span className={`${styles.badge} ${styles.priceBadge}`}>
            <PriceTagIcon />
            Price
          </span>
        ) : (
          <span className={`${styles.badge} ${styles.productBadge}`}>
            <PackageIcon />
            Product
          </span>
        )}
      </td>

      <td className={styles.cell}>
        <div className={styles.flexItem}>
          {lock.scope === "all" ? (
            <>
              <GlobeIcon />
              <div>
                <div className={styles.mainText}>All products</div>
                <div className={styles.subText}>All current & future products</div>
              </div>
            </>
          ) : (
            <>
              <DottedSquareIcon />
              <div>
                <div className={styles.mainText}>
                  Selected products ({lock.scopeData?.selectedCount || 0})
                </div>
                <div className={styles.subText}>
                  {lock.scopeData?.selectedCount || 0} products selected
                </div>
              </div>
            </>
          )}
        </div>
      </td>

      <td className={styles.cell}>
        <div className={styles.flexItem}>
          <PeopleIcon />
          <div>
            {lock.accessType === "logged_in" ? (
              <>
                <div className={styles.mainText}>Logged-in</div>
                <div className={styles.subText}>customers</div>
              </>
            ) : (
              <>
                <div className={styles.mainText}>Customer tag</div>
                <div className={styles.subText}>{lock.accessData?.tag || ""}</div>
              </>
            )}
          </div>
        </div>
      </td>

      <td className={styles.cell}>
        <StatusBadge status={lock.status} />
      </td>

      <td className={styles.cell}>
        <span className={styles.updatedDate}>{formatDate(lock.updatedAt)}</span>
      </td>

      <td className={`${styles.cell} ${styles.actionCell}`}>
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
