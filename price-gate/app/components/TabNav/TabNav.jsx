import styles from "./TabNav.module.css";

export default function TabNav({ tabs, activeTab, onTabChange }) {
  return (
    <div className={styles.tabContainer}>
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        const countText = tab.count !== undefined ? ` (${tab.count})` : "";
        return (
          <button
            key={tab.id}
            type="button"
            className={`${styles.tab} ${isActive ? styles.active : ""}`}
            onClick={() => onTabChange(tab.id)}
          >
            <span className={styles.label}>{tab.label}</span>
            {tab.count !== undefined && (
              <span className={styles.count}>{countText}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
