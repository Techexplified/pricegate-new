import { useState, useEffect } from "react";
import { useLoaderData, useNavigate, useSubmit, useSearchParams, redirect } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { syncLocksValidationConfig } from "../services/validationSync.server";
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
  });

  if (!lock) {
    return { error: "Lock not found" };
  }

  const formData = await request.formData();
  const actionType = formData.get("actionType");

  if (actionType === "toggleStatus") {
    const newStatus = lock.status === "active" ? "inactive" : "active";
    const updated = await db.lock.update({
      where: { id },
      data: { status: newStatus },
    });
    await syncLocksValidationConfig(admin, session.shop);
    return { success: true, lock: updated };
  }

  if (actionType === "deactivate") {
    const updated = await db.lock.update({
      where: { id },
      data: { status: "inactive" },
    });
    await syncLocksValidationConfig(admin, session.shop);
    return { success: true, lock: updated };
  }

  if (actionType === "activate") {
    const updated = await db.lock.update({
      where: { id },
      data: { status: "active" },
    });
    await syncLocksValidationConfig(admin, session.shop);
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
    const protectionType = formData.get("protectionType") || lock.protectionType;
    const scope = formData.get("scope") || lock.scope;
    const accessType = formData.get("accessType") || lock.accessType;
    const accessTag = formData.get("accessTag") || "";
    const unauthorizedExperience = formData.get("unauthorizedExperience") || lock.unauthorizedExperience;
    const unauthorizedMessage = formData.get("unauthorizedMessage") || lock.unauthorizedMessage;
    const allowPreviewForOwner = formData.get("allowPreviewForOwner") === "true";
    const evaluationPriority = formData.get("evaluationPriority") || lock.evaluationPriority;
    const selectedProductIds = formData.get("selectedProductIds") 
      ? JSON.parse(formData.get("selectedProductIds")) 
      : null;

    // Update Lock in DB
    const updated = await db.lock.update({
      where: { id },
      data: {
        name,
        description,
        protectionType,
        scope,
        accessType,
        accessData: accessType === "customer_tag" ? { tag: accessTag } : {},
        unauthorizedExperience,
        unauthorizedMessage,
        allowPreviewForOwner,
        evaluationPriority,
      },
    });

    // Handle scope selection sync
    if (scope === "selected" && selectedProductIds) {
      await db.lockProduct.deleteMany({
        where: { lockId: id },
      });
      if (selectedProductIds.length > 0) {
        await db.lockProduct.createMany({
          data: selectedProductIds.map((productId) => ({
            lockId: id,
            productId,
          })),
        });
      }
    } else if (scope === "all") {
      await db.lockProduct.deleteMany({
        where: { lockId: id },
      });
    }

    await syncLocksValidationConfig(admin, session.shop);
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

const TagIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
    <line x1="7" y1="7" x2="7.01" y2="7" />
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

const EyeOffIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

const SettingsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

const LockIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={styles.restrictedIcon}>
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const InfoCircleIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.activityNoticeIcon}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </svg>
);

const ShirtIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.38 3.46L16 6.09V4a2 2 0 0 0-2-2H10a2 2 0 0 0-2 2v2.09L3.62 3.46a2 2 0 0 0-2.38.38l-1 1a2 2 0 0 0 .38 2.38L4 9.09V20a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9.09l3.38-2.87a2 2 0 0 0 .38-2.38l-1-1a2 2 0 0 0-2.38-.38z" />
  </svg>
);

const ExtLinkIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </svg>
);

const CloseIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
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
  const [activeEditSection, setActiveEditSection] = useState("name"); // "name" | "protectionType" | "scope" | "access" | "experience" | "settings"

  const [editLockName, setEditLockName] = useState("");
  const [editLockDesc, setEditLockDesc] = useState("");
  const [editProtectionType, setEditProtectionType] = useState("price");
  const [editScope, setEditScope] = useState("all");
  const [editAccessType, setEditAccessType] = useState("customer_tag");
  const [editAccessTag, setEditAccessTag] = useState("");
  const [editExperience, setEditExperience] = useState("Replace price with text");
  const [editMessage, setEditMessage] = useState("");
  const [editAllowPreview, setEditAllowPreview] = useState(true);
  const [editPriority, setEditPriority] = useState("Medium");
  const [editSelectedProductIds, setEditSelectedProductIds] = useState([]);

  // Product selector modal state
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);

  // Deactivate and delete modal states
  const [isDeactivateModalOpen, setIsDeactivateModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const currentPage = parseInt(searchParams.get("page") || "1", 10);
  const isLoadingProducts = navigate.state === "loading";

  const handleOpenEdit = (section) => {
    setActiveEditSection(section);
    setEditLockName(lock.name || "");
    setEditLockDesc(lock.description || "");
    setEditProtectionType(lock.protectionType || "price");
    setEditScope(lock.scope || "all");
    setEditAccessType(lock.accessType || "customer_tag");
    setEditAccessTag(lock.accessData?.tag || "wholesale");
    setEditExperience(lock.unauthorizedExperience || "Replace price with text");
    setEditMessage(lock.unauthorizedMessage || "Login to view price");
    setEditAllowPreview(lock.allowPreviewForOwner !== false);
    setEditPriority(lock.evaluationPriority || "Medium");
    setEditSelectedProductIds(lock.lockedProducts?.map(lp => lp.productId) || []);
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    submit(
      {
        actionType: "updateLock",
        name: editLockName,
        description: editLockDesc,
        protectionType: editProtectionType,
        scope: editScope,
        accessType: editAccessType,
        accessTag: editAccessTag,
        unauthorizedExperience: editExperience,
        unauthorizedMessage: editMessage,
        allowPreviewForOwner: String(editAllowPreview),
        evaluationPriority: editPriority,
        selectedProductIds: JSON.stringify(editSelectedProductIds),
      },
      { method: "post" }
    );
    setIsEditModalOpen(false);
  };

  const handleToggleStatus = () => {
    submit({ actionType: "toggleStatus" }, { method: "post" });
    setLock(prev => ({
      ...prev,
      status: prev.status === "active" ? "inactive" : "active",
      updatedAt: new Date().toISOString()
    }));
  };

  const handleDeactivate = () => {
    submit({ actionType: "deactivate" }, { method: "post" });
    setLock(prev => ({
      ...prev,
      status: "inactive",
      updatedAt: new Date().toISOString()
    }));
    setIsDeactivateModalOpen(false);
  };

  const handleActivate = () => {
    submit({ actionType: "activate" }, { method: "post" });
    setLock(prev => ({
      ...prev,
      status: "active",
      updatedAt: new Date().toISOString()
    }));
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
      case "protectionType":
        return {
          title: "Edit what it protects",
          desc: "Choose what content this lock will hide from unauthorized visitors."
        };
      case "scope":
        return {
          title: "Edit scope",
          desc: "Choose the products this lock applies to."
        };
      case "access":
        return {
          title: "Edit access control",
          desc: "Select who can view the protected content on your store."
        };
      case "experience":
        return {
          title: "Edit restricted experience",
          desc: "Configure what unauthorized visitors see when content is hidden."
        };
      case "settings":
        return {
          title: "Edit additional settings",
          desc: "Configure previews and lock evaluation priority."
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
      <main className={styles.layoutGrid}>
        {/* Left Column: Lock settings info */}
        <section className={styles.mainColumn}>
          <div className={styles.card}>
            <div className={styles.detailsList}>
              {/* 1. What it protects */}
              <div className={styles.detailItem}>
                <div className={styles.detailIconWrapper}>
                  <TagIcon />
                </div>
                <div className={styles.detailContent}>
                  <h3 className={styles.detailLabel}>What it protects</h3>
                  <p className={styles.detailValue}>
                    {lock.protectionType === "price" ? "Hide Price" : "Hide Product & Content"}
                  </p>
                </div>
                <div className={styles.detailActions}>
                  <button className={styles.btnEdit} onClick={() => handleOpenEdit("protectionType")}>Edit</button>
                </div>
              </div>

              {/* 2. Scope */}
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

              {/* 3. Access */}
              <div className={styles.detailItem}>
                <div className={styles.detailIconWrapper}>
                  <PeopleIcon />
                </div>
                <div className={styles.detailContent}>
                  <h3 className={styles.detailLabel}>Access (who gets access)</h3>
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

              {/* 4. Restricted experience */}
              <div className={styles.detailItem}>
                <div className={styles.detailIconWrapper}>
                  <EyeOffIcon />
                </div>
                <div className={styles.detailContent}>
                  <h3 className={styles.detailLabel}>Restricted experience (for unauthorized visitors)</h3>
                  <div className={styles.detailValue}>
                    <p>{lock.unauthorizedExperience}</p>
                    {lock.unauthorizedExperience === "Replace price with text" && lock.unauthorizedMessage && (
                      <p style={{ marginTop: "4px" }}>
                        <strong>Message:</strong> &quot;{lock.unauthorizedMessage}&quot;
                      </p>
                    )}
                  </div>
                  
                  {/* Call-to-action */}
                  <div className={styles.ctaBox}>
                    <span className={styles.ctaText}>
                      Call-to-action: Go to: Login page (opens in same tab)
                    </span>
                    <button className={styles.ctaLinkBtn} aria-label="Open Link" onClick={() => alert("CTA links to login page.")}>
                      <ExtLinkIcon />
                    </button>
                  </div>
                </div>
                <div className={styles.detailActions}>
                  <button className={styles.btnEdit} onClick={() => handleOpenEdit("experience")}>Edit</button>
                </div>
              </div>

              {/* 5. Additional Settings */}
              <div className={styles.detailItem}>
                <div className={styles.detailIconWrapper}>
                  <SettingsIcon />
                </div>
                <div className={styles.detailContent}>
                  <h3 className={styles.detailLabel}>Additional settings</h3>
                  <div className={styles.detailValue}>
                    <ul>
                      {lock.allowPreviewForOwner && (
                        <li>Allow preview for store owner and staff</li>
                      )}
                      <li>Lock evaluation priority: {lock.evaluationPriority || "Medium"}</li>
                      <li>This lock is evaluated based on its priority.</li>
                    </ul>
                  </div>
                </div>
                <div className={styles.detailActions}>
                  <button className={styles.btnEdit} onClick={() => handleOpenEdit("settings")}>Edit</button>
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
                      ? "This lock is active and protecting your store."
                      : "This lock is not active and is currently a draft."}
                  </p>
                </div>
                <ToggleSwitch
                  id="lock-status-toggle"
                  checked={lock.status === "active"}
                  onChange={handleToggleStatus}
                />
              </div>
            </div>
          </div>

          {/* B. Preview card */}
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <h3 className={styles.cardTitle}>Preview (unauthorized visitor view)</h3>
              <a href="#preview" onClick={(e) => { e.preventDefault(); alert("Opening storefront preview..."); }} className={styles.cardLink}>
                Open preview
              </a>
            </div>
            <div className={styles.cardBody}>
              <div className={styles.previewWidget}>
                <div className={styles.previewPlaceholder}>
                  <div className={styles.previewProductSkeleton}>
                    <div className={styles.previewImgSkeleton}>
                      <ShirtIcon />
                    </div>
                    <div className={styles.previewTextSkeleton}>
                      <div className={`${styles.skeletonLine} ${styles.medium}`}></div>
                      <div className={`${styles.skeletonLine} ${styles.short}`}></div>
                      {lock.protectionType === "price" && (
                        <div className={styles.previewPriceSkeleton}>$••••</div>
                      )}
                    </div>
                  </div>
                  
                  <div className={styles.restrictedNotice}>
                    <LockIcon />
                    <div className={styles.restrictedContent}>
                      <h4 className={styles.restrictedTitle}>This content is restricted.</h4>
                      <p className={styles.restrictedText}>
                        {lock.protectionType === "price" && lock.unauthorizedExperience === "Replace price with text"
                          ? lock.unauthorizedMessage
                          : "Please log in with an authorized account to view this content."}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* C. Lock activity card */}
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
                <span>Analytics will appear here once this lock starts receiving traffic.</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer Section with Actions */}
      <footer className={styles.footerSection}>
        <p className={styles.footerLeftText}>
          {lock.status === "active"
            ? "Deactivating will stop this lock from protecting your store."
            : "Activate this lock to start protecting your store."}
        </p>
        <div className={styles.footerButtons}>
          {lock.status === "active" ? (
            <button className={styles.btnDanger} onClick={() => setIsDeactivateModalOpen(true)}>
              Deactivate lock
            </button>
          ) : (
            <Button variant="primary" onClick={handleActivate}>
              Activate lock
            </Button>
          )}
          <button className={styles.btnDanger} onClick={() => setIsDeleteModalOpen(true)}>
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
                        placeholder="Wholesale Price Lock"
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
                        placeholder="e.g. Hide prices for wholesale visitors only"
                      />
                    </div>
                  </>
                )}

                {activeEditSection === "protectionType" && (
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel} htmlFor="protection-type-field">What it protects</label>
                    <select
                      className={styles.formSelect}
                      id="protection-type-field"
                      value={editProtectionType}
                      onChange={(e) => setEditProtectionType(e.target.value)}
                    >
                      <option value="price">Hide Price</option>
                      <option value="product">Hide Product & Content</option>
                    </select>
                  </div>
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
                      <label className={styles.formLabel} htmlFor="access-type-field">Who gets access</label>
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

                {activeEditSection === "experience" && (
                  <>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel} htmlFor="experience-field">Restricted experience</label>
                      <select
                        className={styles.formSelect}
                        id="experience-field"
                        value={editExperience}
                        onChange={(e) => setEditExperience(e.target.value)}
                      >
                        <option value="Replace price with text">Replace price with text</option>
                        <option value="Hide price">Hide price</option>
                      </select>
                    </div>
                    
                    {editExperience === "Replace price with text" && (
                      <div className={styles.formGroup}>
                        <label className={styles.formLabel} htmlFor="experience-message-field">Message</label>
                        <input
                          className={styles.formInput}
                          type="text"
                          id="experience-message-field"
                          value={editMessage}
                          onChange={(e) => setEditMessage(e.target.value)}
                          placeholder="e.g. Login to view price"
                          required
                        />
                      </div>
                    )}
                  </>
                )}

                {activeEditSection === "settings" && (
                  <>
                    <div className={styles.formCheckboxGroup}>
                      <input
                        className={styles.formCheckbox}
                        type="checkbox"
                        id="allow-preview-field"
                        checked={editAllowPreview}
                        onChange={(e) => setEditAllowPreview(e.target.checked)}
                      />
                      <label className={styles.formCheckboxLabel} htmlFor="allow-preview-field">
                        Allow preview for store owner and staff
                      </label>
                    </div>
                    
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
                  </>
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
