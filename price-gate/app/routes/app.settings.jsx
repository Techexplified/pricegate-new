import { useState } from "react";
import Button from "../components/Button/Button";
import ToggleSwitch from "../components/ToggleSwitch/ToggleSwitch";
import SettingsSection from "../components/SettingsSection/SettingsSection";
import ThemeCompatibilityCard from "../components/ThemeCompatibilityCard/ThemeCompatibilityCard";
import DeleteAllDataModal from "../components/DeleteAllDataModal/DeleteAllDataModal";
import styles from "./app.settings.module.css";

const themeInfo = {
  name: "Dawn",
  version: "15.2.0",
  isCompatible: true,
};

const TrashIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.deleteIcon}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

export default function SettingsPage() {
  const [appEnabled, setAppEnabled] = useState(true);
  const [defaultMessage, setDefaultMessage] = useState("Login to view price");
  const [loggingEnabled, setLoggingEnabled] = useState(false);
  const [deleteAllDataModal, setDeleteAllDataModal] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  const handleToggleAppEnabled = (checked) => {
    setAppEnabled(checked);
    setHasChanges(true);
  };

  const handleMessageChange = (e) => {
    const value = e.target.value;
    if (value.length <= 60) {
      setDefaultMessage(value);
      setHasChanges(true);
    }
  };

  const handleToggleLogging = (checked) => {
    setLoggingEnabled(checked);
    setHasChanges(true);
  };

  const handleSaveChanges = () => {
    console.log("Settings saved:", { appEnabled, defaultMessage, loggingEnabled });
    // TODO: call server action to persist settings to the database
    setHasChanges(false);
  };

  const handleConfirmDeleteAll = () => {
    console.log("All Price Gate data deleted!");
    // TODO: call server action to delete settings/data
    setDeleteAllDataModal(false);
  };

  return (
    <div className={styles.container}>
      <div className={styles.main}>
        {/* Header Section */}
        <header className={styles.header}>
          <h1 className={styles.pageTitle}>Settings</h1>
          <p className={styles.subtext}>Manage global preferences for Price Gate.</p>
        </header>

        {/* 1. App Status */}
        <SettingsSection
          title="App status"
          description="Enable or disable Price Gate across your store."
        >
          <div className={styles.statusRow}>
            <div className={styles.statusLabel}>
              <span>Price Gate is</span>
              <span className={`${styles.pill} ${appEnabled ? styles.pillEnabled : styles.pillDisabled}`}>
                {appEnabled ? "Enabled" : "Disabled"}
              </span>
            </div>
            <ToggleSwitch
              id="app-status-toggle"
              checked={appEnabled}
              onChange={handleToggleAppEnabled}
            />
          </div>
        </SettingsSection>

        {/* 2. Default Unauthorized Message */}
        <SettingsSection
          title="Default unauthorized message"
          description="This message is shown when visitors don't have access to prices."
        >
          <div className={styles.inputGroup}>
            <label htmlFor="default-message-input" className={styles.inputLabel}>
              Message
            </label>
            <div className={styles.inputWrapper}>
              <input
                id="default-message-input"
                type="text"
                className={styles.textInput}
                placeholder="Login to view price"
                value={defaultMessage}
                onChange={handleMessageChange}
                maxLength={60}
              />
              <span className={styles.charCounter}>
                {defaultMessage.length}/60
              </span>
            </div>
            <p className={styles.inputHelperText}>
              This can be overridden for individual locks.
            </p>
          </div>
        </SettingsSection>

        {/* 3. Theme Compatibility */}
        <SettingsSection
          title="Theme compatibility"
          description="Ensure Price Gate works with your current theme."
        >
          <ThemeCompatibilityCard
            themeName={themeInfo.name}
            themeVersion={themeInfo.version}
            onCheckAgain={() => console.log("Checking theme compatibility...")}
          />
        </SettingsSection>

        {/* 4. Logging */}
        <SettingsSection
          title="Logging"
          description="Allow us to collect anonymous data to improve the app."
        >
          <div className={styles.loggingRow}>
            <ToggleSwitch
              id="logging-toggle"
              checked={loggingEnabled}
              onChange={handleToggleLogging}
            />
            <label
              htmlFor="logging-toggle"
              className={styles.loggingLabel}
            >
              Enable anonymous usage data
            </label>
          </div>
        </SettingsSection>

        {/* 5. Danger Zone */}
        <SettingsSection
          title="Danger zone"
          description="Permanently delete all Price Gate data from your store."
          isDanger
        >
          <Button
            variant="dangerOutline"
            icon={<TrashIcon />}
            onClick={() => setDeleteAllDataModal(true)}
            className={styles.deleteButton}
          >
            Delete all Price Gate data
          </Button>
        </SettingsSection>

        {/* Sticky Footer Save Changes Button */}
        <div className={styles.pageActions}>
          <Button
            variant="primary"
            onClick={handleSaveChanges}
            disabled={!hasChanges}
            className={styles.saveButton}
          >
            Save changes
          </Button>
        </div>
      </div>

      {/* Confirmation Modal */}
      <DeleteAllDataModal
        isOpen={deleteAllDataModal}
        onCancel={() => setDeleteAllDataModal(false)}
        onConfirmDelete={handleConfirmDeleteAll}
      />
    </div>
  );
}
