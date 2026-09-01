import { useState } from "react";
import RecentLockRow from "../RecentLockRow/RecentLockRow";
import styles from "./RecentLocksTable.module.css";

export default function RecentLocksTable({ locks }) {
  const [openMenuId, setOpenMenuId] = useState(null);

  const handleToggleMenu = (id) => {
    setOpenMenuId((prev) => (prev === id ? null : id));
  };

  return (
    <div className={styles.tableContainer}>
      <table className={styles.table}>
        <thead>
          <tr className={styles.headerRow}>
            <th className={styles.headerCell}>Lock name</th>
            <th className={styles.headerCell}>Protects</th>
            <th className={styles.headerCell}>Applies to</th>
            <th className={styles.headerCell}>Access</th>
            <th className={styles.headerCell}>Status</th>
            <th className={styles.headerCell}>Updated</th>
            <th className={styles.actionHeaderCell}></th>
          </tr>
        </thead>
        <tbody>
          {locks.map((lock) => (
            <RecentLockRow
              key={lock.id}
              lock={lock}
              isMenuOpen={openMenuId === lock.id}
              onToggleMenu={() => handleToggleMenu(lock.id)}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
