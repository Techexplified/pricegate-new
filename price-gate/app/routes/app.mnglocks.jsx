import { useState, useEffect } from "react";
import { useNavigate, useLoaderData, useFetcher } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { syncLocksValidationConfig } from "../services/validationSync.server";
import { validateLockInput } from "../services/lockInputValidation.server";
import Button from "../components/Button/Button";
import InfoBanner from "../components/InfoBanner/InfoBanner";
import TabNav from "../components/TabNav/TabNav";
import LockTable from "../components/LockTable/LockTable";
import DeactivateLockModal from "../components/DeactivateLockModal/DeactivateLockModal";
import DeleteLockModal from "../components/DeleteLockModal/DeleteLockModal";
import { requireCompletedOnboarding } from "../services/onboarding.server";
import styles from "./app.mnglocks.module.css";

// Loader to fetch existing locks for the current shop
export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  await requireCompletedOnboarding(shopId, request);

  const settings = await db.appSettings.findFirst({
    where: {
      OR: [
        { shopId },
        { shop: { domain: shopId } },
        { shop: { id: shopId } },
      ],
    },
  });
  const appEnabled = settings ? settings.appEnabled : true;

  const dbLocks = await db.lock.findMany({
    where: {
      OR: [
        { shopId },
        { shop: { domain: shopId } },
        { shop: { id: shopId } },
      ],
    },
    include: {
      lockedProducts: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return {
    appEnabled,
    locks: dbLocks.map((lock) => ({
      id: lock.id,
      name: lock.name,
      description: lock.description,
      scope: lock.scope,
      scopeData: lock.scope === "selected" ? { selectedCount: lock.lockedProducts.length } : null,
      accessType: lock.accessType,
      accessData: lock.accessData,
      status: lock.status,
      updatedAt: lock.updatedAt.toISOString().split("T")[0],
    })),
  };
};

// Action to handle activation, deactivation and deletion of locks
export const action = async ({ request }) => {
  const { session, admin } = await authenticate.admin(request);
  const shopId = session.shop;

  const formData = await request.formData();
  const actionType = formData.get("actionType");
  const lockId = formData.get("lockId");

  // Verify the lock belongs to the shop
  const lock = await db.lock.findFirst({
    where: {
      id: lockId,
      OR: [
        { shopId },
        { shop: { domain: shopId } },
        { shop: { id: shopId } },
      ],
    },
    include: {
      lockedProducts: true,
    },
  });

  if (!lock) {
    return { error: "Lock not found" };
  }

  if (actionType === "deactivate") {
    await db.lock.update({
      where: { id: lockId },
      data: { status: "inactive" },
    });
  } else if (actionType === "activate") {
    const validationError = validateLockInput({
      scope: lock.scope,
      accessType: lock.accessType,
      selectedProductIds: lock.lockedProducts.map(({ productId }) => productId),
      requiredTag: lock.accessData?.tag,
    });
    if (validationError) return { error: validationError };

    await db.lock.update({
      where: { id: lockId },
      data: { status: "active" },
    });
  } else if (actionType === "delete") {
    await db.lock.delete({
      where: { id: lockId },
    });
  }

  // Synchronize active locks with Shopify Cart Validation Function. Do not
  // report a successful status change if Shopify rejected the new policy.
  const syncResult = await syncLocksValidationConfig(admin, shopId);
  if (!syncResult.success) {
    if (actionType === "deactivate" || actionType === "activate") {
      await db.lock.update({ where: { id: lockId }, data: { status: lock.status } });
      await syncLocksValidationConfig(admin, shopId);
    }
    return { error: "Could not update checkout protection. The previous lock state was restored." };
  }

  return { success: true };
};

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={styles.searchIcon}>
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const FilterIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={styles.filterIcon}>
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
  </svg>
);

export default function ManageLocksPage() {
  const navigate = useNavigate();
  const { locks: initialLocks, appEnabled } = useLoaderData();
  const [locks, setLocks] = useState(initialLocks || []);
  const fetcher = useFetcher();

  // Sync state with loaded locks when loader data changes
  useEffect(() => {
    setLocks(initialLocks || []);
  }, [initialLocks]);
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [openMenuId, setOpenMenuId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [deactivateModal, setDeactivateModal] = useState({
    isOpen: false,
    lockId: null,
    lockName: "",
    lockDescription: "",
  });
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    lockId: null,
  });

  // Actions handler
  const handleAction = (actionType, id) => {
    if (actionType === "edit") {
      navigate(`/app/lock/${id}`);
    } else if (actionType === "activate") {
      fetcher.submit(
        { actionType: "activate", lockId: id },
        { method: "post" }
      );
    } else if (actionType === "deactivate") {
      const lockToDeactivate = locks.find((l) => l.id === id);
      if (lockToDeactivate) {
        setDeactivateModal({
          isOpen: true,
          lockId: id,
          lockName: lockToDeactivate.name,
          lockDescription: lockToDeactivate.description || "",
        });
      }
    } else if (actionType === "delete") {
      setDeleteModal({
        isOpen: true,
        lockId: id,
      });
    }
  };

  // Tab count calculation
  const totalCount = locks.length;
  const activeCount = locks.filter((l) => l.status === "active").length;
  const draftCount = locks.filter((l) => l.status === "draft").length;
  const inactiveCount = locks.filter((l) => l.status === "inactive").length;

  const tabs = [
    { id: "all", label: "All locks" },
    { id: "active", label: "Active", count: activeCount },
    { id: "draft", label: "Draft", count: draftCount },
    { id: "inactive", label: "Inactive", count: inactiveCount },
  ];

  // Filtering
  const filteredLocks = locks.filter((lock) => {
    if (activeTab !== "all" && lock.status !== activeTab) {
      return false;
    }
    if (searchQuery) {
      return lock.name.toLowerCase().includes(searchQuery.toLowerCase());
    }
    return true;
  });

  // Pagination
  const PAGE_SIZE = 10;
  const totalFiltered = filteredLocks.length;
  const totalPages = Math.ceil(totalFiltered / PAGE_SIZE) || 1;
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, totalFiltered);
  const paginatedLocks = filteredLocks.slice(startIndex, endIndex);

  return (
    <div className={styles.pageContainer}>
      {/* Header section */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Locks</h1>
          <p className={styles.pageSubtitle}>
            Manage all your checkout validation rules in one place.
          </p>
        </div>
        <div className={styles.headerRight}>
          <Button variant="primary" onClick={() => navigate("/app/lock")}>
            + Create lock
          </Button>
        </div>
      </header>

      {/* Main content card */}
      <main className={styles.main}>
        {!appEnabled && (
          <div style={{ marginBottom: "16px" }}>
            <InfoBanner
              title="Price Gate is currently disabled in Settings"
              message="All storefront locks are paused and will not take effect on your store until Price Gate is enabled."
              linkText="Open Settings"
              linkHref="/app/settings"
              linkExternal={false}
            />
          </div>
        )}

        <div className={styles.card}>
          {/* Tabs + Search & Filter Row */}
          <div className={styles.controlRow}>
            <TabNav
              tabs={tabs}
              activeTab={activeTab}
              onTabChange={(tabId) => {
                setActiveTab(tabId);
                setCurrentPage(1);
              }}
            />

            <div className={styles.searchRow}>
              <div className={styles.searchInputWrapper}>
                <SearchIcon />
                <input
                  type="text"
                  placeholder="Search locks..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className={styles.searchInput}
                />
              </div>
              <Button variant="secondary" icon={<FilterIcon />}>
                Filter
              </Button>
            </div>
          </div>

          {/* Table */}
          <LockTable
            locks={paginatedLocks}
            openMenuId={openMenuId}
            onToggleMenu={setOpenMenuId}
            onAction={handleAction}
          />

          {/* Pagination Footer */}
          <div className={styles.paginationRow}>
            <span className={styles.paginationText}>
              Showing {totalFiltered === 0 ? 0 : startIndex + 1} to {endIndex} of {totalFiltered} locks
            </span>
            <div className={styles.paginationControls}>
              <button
                type="button"
                className={`${styles.pageButton} ${currentPage === 1 ? styles.disabled : ""}`}
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              >
                &lt;
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  className={`${styles.pageNumberButton} ${
                    currentPage === pageNum ? styles.activePage : ""
                  }`}
                  onClick={() => setCurrentPage(pageNum)}
                >
                  {pageNum}
                </button>
              ))}
              <button
                type="button"
                className={`${styles.pageButton} ${currentPage === totalPages ? styles.disabled : ""}`}
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              >
                &gt;
              </button>
            </div>
          </div>
        </div>

        {/* Info Banner at bottom */}
        <div className={styles.bannerContainer}>
          <InfoBanner
            title="About checkout validation"
            message="Locks enforce checkout rules to ensure only authorized customers can purchase locked products."
            linkText="Learn more about locks"
            linkHref="#learn-more"
          />
        </div>
      </main>

      <DeactivateLockModal
        isOpen={deactivateModal.isOpen}
        lockName={deactivateModal.lockName}
        lockDescription={deactivateModal.lockDescription}
        onCancel={() =>
          setDeactivateModal({
            isOpen: false,
            lockId: null,
            lockName: "",
            lockDescription: "",
          })
        }
        onConfirmDeactivate={() => {
          fetcher.submit(
            { actionType: "deactivate", lockId: deactivateModal.lockId },
            { method: "post" }
          );
          setDeactivateModal({
            isOpen: false,
            lockId: null,
            lockName: "",
            lockDescription: "",
          });
        }}
      />

      <DeleteLockModal
        isOpen={deleteModal.isOpen}
        onCancel={() => setDeleteModal({ isOpen: false, lockId: null })}
        onConfirmDelete={() => {
          fetcher.submit(
            { actionType: "delete", lockId: deleteModal.lockId },
            { method: "post" }
          );
          setDeleteModal({ isOpen: false, lockId: null });
        }}
      />
    </div>
  );
}
