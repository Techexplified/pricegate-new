import LockRow from "../LockRow/LockRow";
import styles from "./LockTable.module.css";

const ChevronDownIcon = () => (
  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={styles.sortIcon}>
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

export default function LockTable({ locks, openMenuId, onToggleMenu, onAction }) {
  return (
    <div className={styles.tableContainer}>
      <table className={styles.table}>
        <thead>
          <tr className={styles.headerRow}>
            <th className={`${styles.headerCell} ${styles.nameHeader}`}>Lock name</th>
            <th className={styles.headerCell}>Protects</th>
            <th className={styles.headerCell}>Applies to</th>
            <th className={styles.headerCell}>Access</th>
            <th className={styles.headerCell}>Status</th>
            <th className={styles.headerCell}>
              Updated <ChevronDownIcon />
            </th>
            <th className={`${styles.headerCell} ${styles.actionHeader}`}></th>
          </tr>
        </thead>
        <tbody>
          {locks.length === 0 ? (
            <tr>
              <td colSpan={7} className={styles.emptyCell}>
                No locks found matching the criteria.
              </td>
            </tr>
          ) : (
            locks.map((lock) => (
              <LockRow
                key={lock.id}
                lock={lock}
                isMenuOpen={openMenuId === lock.id}
                onToggleMenu={() => onToggleMenu(openMenuId === lock.id ? null : lock.id)}
                onAction={onAction}
              />
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
