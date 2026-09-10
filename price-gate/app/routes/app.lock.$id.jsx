import { useState, useEffect } from "react";
import { useLoaderData, useNavigate, useSubmit, useSearchParams, useActionData, useNavigation, redirect } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { syncLocksValidationConfig } from "../services/validationSync.server";
import { validateLockInput } from "../services/lockInputValidation.server";
import styles from "./app.lock.$id.module.css";
import StatusBadge from "../components/StatusBadge/StatusBadge";
import ToggleSwitch from "../components/ToggleSwitch/ToggleSwitch";
import Button from "../components/Button/Button";
import ProductSelectionModal from "../components/ProductSelectionModal/ProductSelectionModal";
import DeactivateLockModal from "../components/DeactivateLockModal/DeactivateLockModal";
import DeleteLockModal from "../components/DeleteLockModal/DeleteLockModal";

export async function loader({ request, params }) {
  const { session, admin } = await authenticate.admin(request);
  const { id } = params;

  const lock = await db.lock.findFirst({
    where: {
      id,
      shopId: session.shop,
    },
    include: {
      lockedProducts: true,
    },
  });

  if (!lock) {
    throw new Response("Lock not found", { status: 404 });
  }

  // Fetch products from Shopify for the ProductSelectionModal
  const url = new URL(request.url);
  const search = url.searchParams.get("search") || "";
  let products = [];
  let pageInfo = {};
  let totalCount = 0;
  let shopName = "Store";

  try {
    const response = await admin.graphql(`
      query GetProducts($first: Int!, $query: String) {
        products(first: $first, query: $query, sortKey: TITLE) {
          edges {
            node {
              id
              title
              status
              productType
              handle
              featuredImage {
                url
                altText
              }
            }
          }
          pageInfo {
            hasNextPage
            hasPreviousPage
            endCursor
            startCursor
          }
          totalCount
        }
        shop {
          name
        }
      }
    `, {
      variables: {
        first: 50,
        query: search || null,
      },
    });

    const responseJson = await response.json();
    if (!responseJson.errors) {
      const productsData = responseJson.data?.products || {};
      shopName = responseJson.data?.shop?.name || "Store";
      products = (productsData.edges || []).map(({ node }) => ({
        id: node.id,
        title: node.title,
        status: node.status,
        productType: node.productType || "Uncategorized",
        imageUrl: node.featuredImage?.url || null,
        handle: node.handle,
      }));
      pageInfo = productsData.pageInfo || {};
      totalCount = productsData.totalCount || 0;
    }
  } catch (error) {
    console.error("Failed to fetch products:", error);
  }

  return {
    lock: {
      ...lock,
      createdAt: lock.createdAt.toISOString(),
      updatedAt: lock.updatedAt.toISOString(),
    },
    products,
    pageInfo,
    shopName,
    totalCount,
  };
}

export async function action({ request, params }) {
  const { session, admin } = await authenticate.admin(request);
  const { id } = params;

  // Verify the lock belongs to the shop
  const lock = await db.lock.findFirst({
    where: { id, shopId: session.shop },
    include: { lockedProducts: true },
  });

  if (!lock) {
    return { error: "Lock not found" };
  }

  const syncStatusChange = async (previousStatus) => {
    const syncResult = await syncLocksValidationConfig(admin, session.shop);
    if (syncResult.success) return true;

    // Restore the previous local policy and make one best-effort attempt to
    // restore Shopify's policy too. Never report a failed activation as active.
    await db.lock.update({ where: { id }, data: { status: previousStatus } });
    await syncLocksValidationConfig(admin, session.shop);
    return false;
  };

  const validateExistingLockForActivation = () =>
    validateLockInput({
      scope: lock.scope,
      accessType: lock.accessType,
      selectedProductIds: lock.lockedProducts.map(({ productId }) => productId),
      requiredTag: lock.accessData?.tag,
    });

  const restoreLockSnapshot = async () => {
    await db.$transaction(async (tx) => {
      await tx.lock.update({
        where: { id },
        data: {
          name: lock.name,
          description: lock.description,
          scope: lock.scope,
          accessType: lock.accessType,
          accessData: lock.accessData ?? {},
          evaluationPriority: lock.evaluationPriority,
          customMessage: lock.customMessage,
          status: lock.status,
        },
      });
      await tx.lockProduct.deleteMany({ where: { lockId: id } });
      if (lock.lockedProducts.length > 0) {
        await tx.lockProduct.createMany({
          data: lock.lockedProducts.map(({ productId }) => ({ lockId: id, productId })),
        });
      }
    });
  };

  const formData = await request.formData();
  const actionType = formData.get("actionType");

  if (actionType === "toggleStatus") {
    const newStatus = lock.status === "active" ? "inactive" : "active";
    if (newStatus === "active") {
      const validationError = validateExistingLockForActivation();
      if (validationError) return { error: validationError };
    }
    const updated = await db.lock.update({
      where: { id },
      data: { status: newStatus },
    });
    if (!(await syncStatusChange(lock.status))) {
      return { error: "Could not update checkout protection. The previous status was restored." };
    }
    return { success: true, lock: updated };
  }

  if (actionType === "deactivate") {
    const updated = await db.lock.update({
      where: { id },
      data: { status: "inactive" },
    });
    if (!(await syncStatusChange(lock.status))) {
      return { error: "Could not update checkout protection. The previous status was restored." };
    }
    return { success: true, lock: updated };
  }

  if (actionType === "activate") {
    const validationError = validateExistingLockForActivation();
    if (validationError) return { error: validationError };
    const updated = await db.lock.update({
      where: { id },
      data: { status: "active" },
    });
    if (!(await syncStatusChange(lock.status))) {
      return { error: "Could not update checkout protection. The previous status was restored." };
    }
    return { success: true, lock: updated };
  }

  if (actionType === "delete") {
    await db.lock.delete({
      where: { id },
    });
    await syncLocksValidationConfig(admin, session.shop);
    return redirect("/app/mnglocks");
  }

  if (actionType === "updateLock") {
    const name = formData.get("name") || lock.name;
    const description = formData.get("description") || lock.description;
    const scope = formData.get("scope") || lock.scope;
    const accessType = formData.get("accessType") || lock.accessType;
    const accessTag = String(formData.get("accessTag") || "").trim();
    const evaluationPriority = formData.get("evaluationPriority") || lock.evaluationPriority;
    const customMessage = formData.get("customMessage") || lock.customMessage;
    let selectedProductIds = null;
    if (formData.get("selectedProductIds")) {
      try {
        const parsedProductIds = JSON.parse(formData.get("selectedProductIds"));
        if (!Array.isArray(parsedProductIds)) {
          return { error: "Invalid protected products." };
        }
        selectedProductIds = [...new Set(parsedProductIds.map((productId) => String(productId).trim()))];
      } catch {
        return { error: "Invalid protected products." };
      }
    }

    const validationError = validateLockInput({
      scope,
      accessType,
      selectedProductIds: scope === "selected" ? selectedProductIds : [],
      requiredTag: accessTag,
    });
    if (validationError) return { error: validationError };

    // Apply the lock fields and its product relation as one database change.
    const updated = await db.$transaction(async (tx) => {
      const updatedLock = await tx.lock.update({
        where: { id },
        data: {
          name,
          description,
          scope,
          accessType,
          accessData: accessType === "customer_tag" ? { tag: accessTag } : {},
          evaluationPriority,
          customMessage,
        },
      });

      if (scope === "selected" && selectedProductIds) {
        await tx.lockProduct.deleteMany({ where: { lockId: id } });
        await tx.lockProduct.createMany({
          data: selectedProductIds.map((productId) => ({ lockId: id, productId })),
        });
      } else if (scope === "all") {
        await tx.lockProduct.deleteMany({ where: { lockId: id } });
      }

      return updatedLock;
    });

    const syncResult = await syncLocksValidationConfig(admin, session.shop);
    if (!syncResult.success) {
      // Keep the database and Shopify's enforcement policy aligned. In
      // particular, a failed update must not leave newly protected products
      // unprotected at checkout.
      await restoreLockSnapshot();
      await syncLocksValidationConfig(admin, session.shop);
      return { error: "Could not update checkout protection. The previous rule was restored." };
    }
    return { success: true, lock: updated };
  }

  return { error: "Invalid action" };
}

// Inline SVGs for aesthetics
const BackArrowIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={styles.backIcon}>
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </svg>
);

const CalendarIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.metaIcon}>
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
  </svg>
);

const ClockIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.metaIcon}>
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const UserIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.metaIcon}>
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const GlobeIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);

const PeopleIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const SettingsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

const InfoCircleIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.activityNoticeIcon}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </svg>
);

const CloseIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const ChatIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
);

function formatDate(dateString) {
  if (!dateString) return "";
  const date = new Date(dateString);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[date.getMonth()];
  const day = date.getDate();
  const year = date.getFullYear();
  let hours = date.getHours();
  const minutes = date.getMinutes();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12;
  const minutesStr = minutes < 10 ? "0" + minutes : minutes;
  return `${month} ${day}, ${year} at ${hours}:${minutesStr} ${ampm}`;
}

export default function LockDetailPage() {
  const loaderData = useLoaderData();
  const actionData = useActionData();
  const navigation = useNavigation();
  const initialLock = loaderData.lock;
  const [lock, setLock] = useState(initialLock);
  const navigate = useNavigate();
  const submit = useSubmit();
  const [searchParams, setSearchParams] = useSearchParams();

  // Sync state with loaded lock when loader data changes
  useEffect(() => {
    setLock(initialLock);
  }, [initialLock]);

  // Edit pop-up Modal local states
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [activeEditSection, setActiveEditSection] = useState("name"); // "name" | "scope" | "access" | "settings" | "message"

  const [editLockName, setEditLockName] = useState("");
  const [editLockDesc, setEditLockDesc] = useState("");
  const [editScope, setEditScope] = useState("all");
  const [editAccessType, setEditAccessType] = useState("customer_tag");
  const [editAccessTag, setEditAccessTag] = useState("");
  const [editPriority, setEditPriority] = useState("Medium");
  const [editCustomMessage, setEditCustomMessage] = useState("");
  const [editSelectedProductIds, setEditSelectedProductIds] = useState([]);

  // Product selector modal state
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);

  // Deactivate and delete modal states
  const [isDeactivateModalOpen, setIsDeactivateModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const currentPage = parseInt(searchParams.get("page") || "1", 10);
  const isLoadingProducts = navigation.state === "loading";
  const isSubmitting = navigation.state === "submitting";

  const handleOpenEdit = (section) => {
    setActiveEditSection(section);
    setEditLockName(lock.name || "");
    setEditLockDesc(lock.description || "");
    setEditScope(lock.scope || "all");
    setEditAccessType(lock.accessType || "customer_tag");
    setEditAccessTag(lock.accessData?.tag || "wholesale");
    setEditPriority(lock.evaluationPriority || "Medium");
    setEditCustomMessage(
      lock.customMessage || "Please log in with an authorized account to purchase this product."
    );
    setEditSelectedProductIds(lock.lockedProducts?.map(lp => lp.productId) || []);
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    submit(
      {
        actionType: "updateLock",
        name: editLockName,
        description: editLockDesc,
        scope: editScope,
        accessType: editAccessType,
        accessTag: editAccessTag,
        evaluationPriority: editPriority,
        customMessage: editCustomMessage,
        selectedProductIds: JSON.stringify(editSelectedProductIds),
      },
      { method: "post" }
    );
    setIsEditModalOpen(false);
  };

  const handleToggleStatus = () => {
    if (isSubmitting) return;
    submit({ actionType: "toggleStatus" }, { method: "post" });
  };

  const handleDeactivate = () => {
    if (isSubmitting) return;
    submit({ actionType: "deactivate" }, { method: "post" });
    setIsDeactivateModalOpen(false);
  };

  const handleActivate = () => {
    if (isSubmitting) return;
    submit({ actionType: "activate" }, { method: "post" });
  };

  const handleDelete = () => {
    submit({ actionType: "delete" }, { method: "post" });
    setIsDeleteModalOpen(false);
  };

  // Pagination navigation handler for ProductSelectionModal
  const handleLoadMore = (cursor, direction, pageNum) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("after");
    nextParams.delete("before");

    if (direction === "next") {
      nextParams.set("after", cursor);
      nextParams.set("page", pageNum.toString());
    } else if (direction === "prev") {
      nextParams.set("before", cursor);
      nextParams.set("page", pageNum.toString());
    } else if (direction === "goto") {
      if (pageNum === 1) {
        nextParams.set("page", "1");
      } else if (pageNum > currentPage) {
        nextParams.set("after", loaderData.pageInfo.endCursor);
        nextParams.set("page", pageNum.toString());
      } else if (pageNum < currentPage) {
        nextParams.set("before", loaderData.pageInfo.startCursor);
        nextParams.set("page", pageNum.toString());
      }
    }

    setSearchParams(nextParams);
  };

  // Search input change handler for ProductSelectionModal
  const handleSearch = (query) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("after");
    nextParams.delete("before");
    nextParams.set("page", "1");
    if (query) {
      nextParams.set("search", query);
    } else {
      nextParams.delete("search");
    }
    setSearchParams(nextParams);
  };

  // Helper to resolve Section titles and descriptions
  const getSectionInfo = () => {
    switch (activeEditSection) {
      case "name":
        return {
          title: "Edit lock name and description",
          desc: "Change how your lock is named and described to your team."
        };
      case "scope":
        return {
          title: "Edit scope",
          desc: "Choose the products this lock applies to."
        };
      case "access":
        return {
          title: "Edit access control",
          desc: "Select who is authorized to checkout and purchase locked products."
        };
      case "settings":
        return {
          title: "Edit evaluation priority",
          desc: "Configure lock evaluation priority during checkout validation."
        };
      case "message":
        return {
          title: "Edit checkout message",
          desc: "Customize the message and button shown to unauthorized visitors in place of checkout buttons."
        };
      default:
        return { title: "Edit information", desc: "" };
    }
  };

  const sectionInfo = getSectionInfo();

  return (
    <div className={styles.pageContainer}>
      {/* Top Header / Navigation Section */}
      <header className={styles.header}>
        <button className={styles.backLink} onClick={() => navigate("/app/mnglocks")}>
          <BackArrowIcon /> Locks
        </button>
        
        <div className={styles.headerMain}>
          <div className={styles.headerLeft}>
            <div className={styles.titleRow}>
              <h1 className={styles.lockTitle}>{lock.name}</h1>
              <StatusBadge status={lock.status} />
            </div>
            {lock.description && (
              <p className={styles.lockDescription}>{lock.description}</p>
            )}
            <div className={styles.metaRow}>
              <span className={styles.metaItem}>
                <CalendarIcon /> Created on {formatDate(lock.createdAt)}
              </span>
              <span className={styles.metaItem}>
                <ClockIcon /> Last updated {formatDate(lock.updatedAt)}
              </span>
              <span className={styles.metaItem}>
                <UserIcon /> Created by {lock.createdBy || "Staff"}
              </span>
            </div>
          </div>

          <div className={styles.headerRight}>
            <Button variant="secondary" onClick={() => alert("More actions (No-op)")}>
              More actions
            </Button>
            <Button variant="primary" onClick={() => handleOpenEdit("name")}>
              Edit lock
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Layout Grid */}
      {actionData?.error && (
        <div className={styles.actionError} role="alert">
          {actionData.error}
        </div>
      )}

      <main className={styles.layoutGrid}>
        {/* Left Column: Lock settings info */}
        <section className={styles.mainColumn}>
          <div className={styles.card}>
            <div className={styles.detailsList}>
              {/* 1. Scope */}
              <div className={styles.detailItem}>
                <div className={styles.detailIconWrapper}>
                  <GlobeIcon />
                </div>
                <div className={styles.detailContent}>
                  <h3 className={styles.detailLabel}>Scope</h3>
                  <p className={styles.detailValue}>
                    {lock.scope === "all" ? (
                      "All products"
                    ) : (
                      `Selected products (${lock.lockedProducts?.length || 0})`
                    )}
                  </p>
                </div>
                <div className={styles.detailActions}>
                  <button className={styles.btnEdit} onClick={() => handleOpenEdit("scope")}>Edit</button>
                </div>
              </div>

              {/* 2. Access */}
              <div className={styles.detailItem}>
                <div className={styles.detailIconWrapper}>
                  <PeopleIcon />
                </div>
                <div className={styles.detailContent}>
                  <h3 className={styles.detailLabel}>Who can checkout</h3>
                  <div className={styles.detailValue}>
                    <ul>
                      <li>Customer is logged in</li>
                      {lock.accessType === "customer_tag" && lock.accessData?.tag && (
                        <li>Customer tag equals {lock.accessData.tag}</li>
                      )}
                    </ul>
                  </div>
                </div>
                <div className={styles.detailActions}>
                  <button className={styles.btnEdit} onClick={() => handleOpenEdit("access")}>Edit</button>
                </div>
              </div>

              {/* 3. Enforcement Settings */}
              <div className={styles.detailItem}>
                <div className={styles.detailIconWrapper}>
                  <SettingsIcon />
                </div>
                <div className={styles.detailContent}>
                  <h3 className={styles.detailLabel}>Enforcement settings</h3>
                  <div className={styles.detailValue}>
                    <ul>
                      <li>Lock evaluation priority: {lock.evaluationPriority || "Medium"}</li>
                      <li>Checkout rules evaluate based on this priority.</li>
                    </ul>
                  </div>
                </div>
                <div className={styles.detailActions}>
                  <button className={styles.btnEdit} onClick={() => handleOpenEdit("settings")}>Edit</button>
                </div>
              </div>

              {/* 4. Checkout Message */}
              <div className={styles.detailItem}>
                <div className={styles.detailIconWrapper}>
                  <ChatIcon />
                </div>
                <div className={styles.detailContent}>
                  <h3 className={styles.detailLabel}>Checkout button message</h3>
                  <div className={styles.detailValue}>
                    <p style={{ margin: "0 0 6px 0" }}>
                      {lock.customMessage || "Please log in with an authorized account to purchase this product."}
                    </p>
                    <span style={{ fontSize: "12px", color: "#6d7175" }}>
                      Replaces checkout & buy buttons for unauthorized visitors on storefront.
                    </span>
                  </div>
                </div>
                <div className={styles.detailActions}>
                  <button className={styles.btnEdit} onClick={() => handleOpenEdit("message")}>Edit</button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Widgets */}
        <section className={styles.rightColumn}>
          {/* A. Lock status toggle card */}
          <div className={styles.card}>
            <div className={styles.cardBody}>
              <div className={styles.statusCardBody}>
                <div className={styles.statusCardText}>
                  <h3 className={styles.statusCardTitle}>Lock status</h3>
                  <p className={styles.statusCardDesc}>
                    {lock.status === "active"
                      ? "This lock is active and enforcing checkout rules."
                      : "This lock is not active and is currently a draft."}
                  </p>
                </div>
                <ToggleSwitch
                  id="lock-status-toggle"
                  checked={lock.status === "active"}
                  onChange={handleToggleStatus}
                  disabled={isSubmitting}
                />
              </div>
            </div>
          </div>

          {/* B. Lock activity card */}
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <h3 className={styles.cardTitle}>Lock activity</h3>
              <a href="#analytics" onClick={(e) => { e.preventDefault(); alert("Opening analytics..."); }} className={styles.cardLink}>
                View analytics
              </a>
            </div>
            <div className={styles.cardBody}>
              <div className={styles.activityGrid}>
                <div className={styles.activityStat}>
                  <span className={styles.activityStatLabel}>Blocked attempts</span>
                  <span className={styles.activityStatValue}>0</span>
                  <span className={styles.activityStatSubtext}>No data yet</span>
                </div>
                <div className={styles.activityStat}>
                  <span className={styles.activityStatLabel}>Affected visitors</span>
                  <span className={styles.activityStatValue}>0</span>
                  <span className={styles.activityStatSubtext}>No data yet</span>
                </div>
                <div className={styles.activityStat}>
                  <span className={styles.activityStatLabel}>Last 7 days</span>
                  <span className={styles.activityStatValue}>0</span>
                  <span className={styles.activityStatSubtext}>No data yet</span>
                </div>
              </div>
              <div className={styles.activityNotice}>
                <InfoCircleIcon />
                <span>Analytics will appear here once checkout validation activity occurs.</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer Section with Actions */}
      <footer className={styles.footerSection}>
        <p className={styles.footerLeftText}>
          {lock.status === "active"
            ? "Deactivating will stop this lock from blocking checkout."
            : "Activate this lock to start enforcing checkout protection."}
        </p>
        <div className={styles.footerButtons}>
          {lock.status === "active" ? (
            <button className={styles.btnDanger} onClick={() => setIsDeactivateModalOpen(true)} disabled={isSubmitting}>
              Deactivate lock
            </button>
          ) : (
            <Button variant="primary" onClick={handleActivate} disabled={isSubmitting}>
              Activate lock
            </Button>
          )}
          <button className={styles.btnDanger} onClick={() => setIsDeleteModalOpen(true)} disabled={isSubmitting}>
            Delete lock
          </button>
        </div>
      </footer>

      {/* Edit Modal Overlay */}
      {isEditModalOpen && (
        <div className={styles.modalOverlay} role="presentation" onClick={() => setIsEditModalOpen(false)}>
          <div className={styles.modalContent} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>{sectionInfo.title}</h2>
              <button className={styles.modalCloseBtn} onClick={() => setIsEditModalOpen(false)} aria-label="Close">
                <CloseIcon />
              </button>
            </div>
            
            <form onSubmit={handleSaveEdit}>
              <div className={styles.modalBody}>
                {sectionInfo.desc && (
                  <p className={styles.modalDesc}>{sectionInfo.desc}</p>
                )}

                {/* Section Specific Form Fields */}
                {activeEditSection === "name" && (
                  <>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel} htmlFor="lock-name-field">Lock name</label>
                      <input
                        className={styles.formInput}
                        type="text"
                        id="lock-name-field"
                        value={editLockName}
                        onChange={(e) => setEditLockName(e.target.value)}
                        placeholder="Wholesale Purchase Lock"
                        required
                      />
                    </div>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel} htmlFor="lock-desc-field">Description</label>
                      <input
                        className={styles.formInput}
                        type="text"
                        id="lock-desc-field"
                        value={editLockDesc}
                        onChange={(e) => setEditLockDesc(e.target.value)}
                        placeholder="e.g. Block checkout for non-wholesale visitors"
                      />
                    </div>
                  </>
                )}

                {activeEditSection === "scope" && (
                  <>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel} htmlFor="scope-field">Scope</label>
                      <select
                        className={styles.formSelect}
                        id="scope-field"
                        value={editScope}
                        onChange={(e) => setEditScope(e.target.value)}
                      >
                        <option value="all">All products</option>
                        <option value="selected">Selected products</option>
                      </select>
                    </div>
                    
                    {editScope === "selected" && (
                      <div className={styles.selectedProductsArea}>
                        <span className={styles.selectedProductsText}>
                          {editSelectedProductIds.length === 0
                            ? "No products selected yet."
                            : `${editSelectedProductIds.length} product(s) selected.`}
                        </span>
                        <button
                          type="button"
                          className={styles.btnSelect}
                          onClick={() => setIsProductModalOpen(true)}
                        >
                          Select products
                        </button>
                      </div>
                    )}
                  </>
                )}

                {activeEditSection === "access" && (
                  <>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel} htmlFor="access-type-field">Who can checkout</label>
                      <select
                        className={styles.formSelect}
                        id="access-type-field"
                        value={editAccessType}
                        onChange={(e) => setEditAccessType(e.target.value)}
                      >
                        <option value="logged_in">Customer is logged in</option>
                        <option value="customer_tag">Customer has tag</option>
                      </select>
                    </div>
                    
                    {editAccessType === "customer_tag" && (
                      <div className={styles.formGroup}>
                        <label className={styles.formLabel} htmlFor="access-tag-field">Customer tag</label>
                        <input
                          className={styles.formInput}
                          type="text"
                          id="access-tag-field"
                          value={editAccessTag}
                          onChange={(e) => setEditAccessTag(e.target.value)}
                          placeholder="e.g. wholesale"
                          required
                        />
                      </div>
                    )}
                  </>
                )}

                {activeEditSection === "settings" && (
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel} htmlFor="priority-field">Lock evaluation priority</label>
                    <select
                      className={styles.formSelect}
                      id="priority-field"
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value)}
                    >
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                )}

                {activeEditSection === "message" && (
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel} htmlFor="custom-message-field">Checkout button message</label>
                    <input
                      className={styles.formInput}
                      type="text"
                      id="custom-message-field"
                      value={editCustomMessage}
                      onChange={(e) => setEditCustomMessage(e.target.value)}
                      placeholder="Please log in with an authorized account to purchase this product."
                      maxLength={150}
                      required
                    />
                    <span style={{ display: "block", fontSize: "12px", color: "#6d7175", marginTop: "4px" }}>
                      {editCustomMessage.length}/150 characters
                    </span>
                  </div>
                )}
              </div>
              
              <div className={styles.modalFooter}>
                <Button variant="secondary" onClick={() => setIsEditModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Select Products Modal Overlay */}
      <ProductSelectionModal
        isOpen={isProductModalOpen}
        onClose={() => setIsProductModalOpen(false)}
        onSelectProducts={(ids) => {
          setEditSelectedProductIds(ids);
          setIsProductModalOpen(false);
        }}
        products={loaderData?.products || []}
        totalCount={loaderData?.totalCount || 0}
        pageInfo={loaderData?.pageInfo || {}}
        onLoadMore={handleLoadMore}
        isLoading={isLoadingProducts}
        shopName={loaderData?.shopName || "Store"}
        initialSelectedIds={editSelectedProductIds}
        currentPage={currentPage}
        onSearch={handleSearch}
      />

      {/* Deactivate Lock Confirmation Modal */}
      <DeactivateLockModal
        isOpen={isDeactivateModalOpen}
        lockName={lock.name}
        lockDescription={lock.description}
        onCancel={() => setIsDeactivateModalOpen(false)}
        onConfirmDeactivate={handleDeactivate}
      />

      {/* Delete Lock Confirmation Modal */}
      <DeleteLockModal
        isOpen={isDeleteModalOpen}
        onCancel={() => setIsDeleteModalOpen(false)}
        onConfirmDelete={handleDelete}
      />
    </div>
  );
}
