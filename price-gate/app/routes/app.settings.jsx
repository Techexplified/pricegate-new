import { useState, useEffect } from "react";
import { useLoaderData, useSubmit, useActionData } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { syncLocksValidationConfig } from "../services/validationSync.server";
import Button from "../components/Button/Button";
import ToggleSwitch from "../components/ToggleSwitch/ToggleSwitch";
import SettingsSection from "../components/SettingsSection/SettingsSection";
import ThemeCompatibilityCard from "../components/ThemeCompatibilityCard/ThemeCompatibilityCard";
import DeleteAllDataModal from "../components/DeleteAllDataModal/DeleteAllDataModal";
import { requireCompletedOnboarding } from "../services/onboarding.server";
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

// Loader: Fetch AppSettings for current shop
export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  await requireCompletedOnboarding(shopId, request);

  // Ensure Shop exists in database
  await db.shop.upsert({
    where: { id: shopId },
    update: {},
    create: {
      id: shopId,
      domain: shopId,
    },
  });

  // Fetch or create AppSettings
  let settings = await db.appSettings.findUnique({
    where: { shopId },
  });

  if (!settings) {
    settings = await db.appSettings.create({
      data: {
        shopId,
        appEnabled: true,
        defaultMessage: "Login to view price",
        loggingEnabled: false,
      },
    });
  }

  return {
    appEnabled: settings.appEnabled,
    defaultMessage: settings.defaultMessage,
    loggingEnabled: settings.loggingEnabled,
  };
};

// Action: Update AppSettings or delete all data
export const action = async ({ request }) => {
  const { session, admin } = await authenticate.admin(request);
  const shopId = session.shop;

  const data = await request.json();

  if (data.actionType === "deleteAllData") {
    await db.lock.deleteMany({
      where: { shopId },
    });
    await db.appSettings.deleteMany({
      where: { shopId },
    });
    await db.onboarding.deleteMany({
      where: { shopId },
    });
    await syncLocksValidationConfig(admin, shopId);
    return { success: true, deleted: true };
  }

  const updated = await db.appSettings.upsert({
    where: { shopId },
    update: {
      appEnabled: data.appEnabled !== undefined ? Boolean(data.appEnabled) : true,
      defaultMessage: data.defaultMessage || "Login to view price",
      loggingEnabled: Boolean(data.loggingEnabled),
    },
    create: {
      shopId,
      appEnabled: data.appEnabled !== undefined ? Boolean(data.appEnabled) : true,
      defaultMessage: data.defaultMessage || "Login to view price",
      loggingEnabled: Boolean(data.loggingEnabled),
    },
  });

  // Synchronize active locks & global enabled state with Shopify Validation Function
  await syncLocksValidationConfig(admin, shopId);

  return { success: true, settings : updated };
};

export default function SettingsPage() {
  const loaderData = useLoaderData();
  const actionData = useActionData();
  const submit = useSubmit();

  const [appEnabled, setAppEnabled] = useState(loaderData?.appEnabled ?? true);
  const [defaultMessage, setDefaultMessage] = useState(loaderData?.defaultMessage ?? "Login to view price");
  const [loggingEnabled, setLoggingEnabled] = useState(loaderData?.loggingEnabled ?? false);
  const [deleteAllDataModal, setDeleteAllDataModal] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    if (loaderData) {
      setAppEnabled(loaderData.appEnabled ?? true);
      setDefaultMessage(loaderData.defaultMessage ?? "Login to view price");
      setLoggingEnabled(loaderData.loggingEnabled ?? false);
    }
  }, [loaderData]);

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
    submit(
      {
        appEnabled,
        defaultMessage,
        loggingEnabled,
      },
      { method: "post", encType: "application/json" }
    );
    setHasChanges(false);
  };

  const handleConfirmDeleteAll = () => {
    submit(
      { actionType: "deleteAllData" },
      { method: "post", encType: "application/json" }
    );
    setDeleteAllDataModal(false);
    setAppEnabled(true);
    setDefaultMessage("Login to view price");
    setLoggingEnabled(false);
    setHasChanges(false);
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
