import { useState } from "react";
import { useNavigate, useLoaderData, useNavigation, useSearchParams, useSubmit, redirect } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { syncLocksValidationConfig } from "../services/validationSync.server";
import Button from "../components/Button/Button";
import BackButton from "../components/BackButton/BackButton";
import FormSection from "../components/FormSection/FormSection";
import ProtectionTypeToggle from "../components/ProtectionTypeToggle/ProtectionTypeToggle";
import ScopeSelector from "../components/ScopeSelector/ScopeSelector";
import AccessSelector from "../components/AccessSelector/AccessSelector";
import CustomerTagDropdown from "../components/CustomerTagDropdown/CustomerTagDropdown";
import UnauthorizedExperienceSection from "../components/UnauthorizedExperienceSection/UnauthorizedExperienceSection";
import InfoBanner from "../components/InfoBanner/InfoBanner";
import ProductSelectionModal from "../components/ProductSelectionModal/ProductSelectionModal";
import styles from "./app.lock.module.css";

// Action handler to persist lock data to database
export const action = async ({ request }) => {
  const { session, admin } = await authenticate.admin(request);
  const shopId = session.shop;

  let data;
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await request.json();
  } else {
    const formData = await request.formData();
    const rawData = Object.fromEntries(formData);
    let parsedProductIds = [];
    if (rawData.selectedProductIds) {
      if (Array.isArray(rawData.selectedProductIds)) {
        parsedProductIds = rawData.selectedProductIds;
      } else if (typeof rawData.selectedProductIds === "string") {
        try {
          parsedProductIds = JSON.parse(rawData.selectedProductIds);
        } catch {
          parsedProductIds = rawData.selectedProductIds
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        }
      }
    }
    data = {
      ...rawData,
      selectedProductIds: parsedProductIds,
    };
  }

  // Ensure Shop exists in database
  await db.shop.upsert({
    where: { id: shopId },
    update: {},
    create: {
      id: shopId,
      domain: shopId,
    },
  });

  // Create the Lock
  await db.lock.create({
    data: {
      shopId,
      name: data.lockName || "Untitled Lock",
      protectionType: data.protectionType || "price",
      scope: data.scope || "all",
      accessType: data.accessType || "logged_in",
      accessData: data.accessType === "customer_tag" ? { tag: data.selectedCustomerTag } : {},
      unauthorizedExperience: data.unauthorizedExperience || "Replace price with text",
      unauthorizedMessage: data.unauthorizedMessage || "Login to view price",
      status: data.status || "draft",
      lockedProducts: {
        create:
          data.scope === "selected" && Array.isArray(data.selectedProductIds)
            ? data.selectedProductIds.map((productId) => ({
                productId: String(productId),
              }))
            : [],
      },
    },
  });

  // Synchronize active locks with Shopify Cart Validation Function configuration
  await syncLocksValidationConfig(admin, shopId);

  return redirect("/app/mnglocks");
};

const ChevronDownIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

import { requireCompletedOnboarding } from "../services/onboarding.server";

// Server-side loader to fetch products using Shopify Admin GraphQL API
export const loader = async ({ request }) => {
  const { session, admin } = await authenticate.admin(request);
  await requireCompletedOnboarding(session.shop, request);
  const url = new URL(request.url);
  const search = url.searchParams.get("search") || "";
  const after = url.searchParams.get("after");
  const before = url.searchParams.get("before");
  const isPreviousPage = Boolean(before);

  try {
    const response = await admin.graphql(`
      query GetProducts($first: Int, $after: String, $last: Int, $before: String, $query: String) {
        products(first: $first, after: $after, last: $last, before: $before, query: $query, sortKey: TITLE) {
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
        }
        productsCount(query: $query) {
          count
        }
        shop {
          name
        }
      }
    `, {
      variables: {
        first: isPreviousPage ? null : 25,
        after: after || null,
        last: isPreviousPage ? 25 : null,
        before: before || null,
        query: search || null,
      },
    });

    const responseJson = await response.json();
    console.log("loader - Shopify response:", JSON.stringify(responseJson, null, 2));

    if (responseJson.errors) {
      console.error("GraphQL errors:", responseJson.errors);
      return { products: [], pageInfo: {}, shopName: "Store", totalCount: 0 };
    }

    const productsData = responseJson.data?.products || {};
    const shopName = responseJson.data?.shop?.name || "Store";

    const products = (productsData.edges || []).map(({ node }) => ({
      id: node.id,
      title: node.title,
      status: node.status,
      productType: node.productType || "Uncategorized",
      imageUrl: node.featuredImage?.url || null,
      imageAlt: node.featuredImage?.altText || node.title,
      handle: node.handle,
    }));

    return {
      products,
      pageInfo: productsData.pageInfo || {},
      shopName,
      totalCount: responseJson.data?.productsCount?.count || 0,
    };
  } catch (error) {
    console.error("Failed to fetch products:", error.message);
    return { products: [], pageInfo: {}, shopName: "Store", totalCount: 0 };
  }
};

export default function CreateLockPage() {
  const navigate = useNavigate();
  const loaderData = useLoaderData();
  const navigation = useNavigation();
  const [searchParams, setSearchParams] = useSearchParams();
  const submit = useSubmit();

  // Local state for all fields
  const [lockName, setLockName] = useState("");
  const [protectionType, setProtectionType] = useState("price");
  const [scope, setScope] = useState("all");
  const [accessType, setAccessType] = useState("customer_tag");
  const [selectedCustomerTag, setSelectedCustomerTag] = useState("wholesale");
  const [unauthorizedExperience, setUnauthorizedExperience] = useState("Replace price with text");
  const [unauthorizedMessage, setUnauthorizedMessage] = useState("Login to view price");

  // Modal triggering and selected products tracking
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState([]);

  // Check navigation loading state for async pagination/search indicator
  const isLoading = navigation.state === "loading";
  const currentPage = parseInt(searchParams.get("page") || "1", 10);

  const handleSaveAndActivate = () => {
    submit(
      {
        lockName,
        protectionType,
        scope,
        selectedProductIds: JSON.stringify(scope === "selected" ? selectedProductIds : []),
        accessType,
        selectedCustomerTag: accessType === "customer_tag" ? selectedCustomerTag : "",
        unauthorizedExperience,
        unauthorizedMessage,
        status: "active",
      },
      { method: "post" }
    );
  };

  const handleSaveDraft = (e) => {
    e.preventDefault();
    submit(
      {
        lockName,
        protectionType,
        scope,
        selectedProductIds: JSON.stringify(scope === "selected" ? selectedProductIds : []),
        accessType,
        selectedCustomerTag: accessType === "customer_tag" ? selectedCustomerTag : "",
        unauthorizedExperience,
        unauthorizedMessage,
        status: "draft",
      },
      { method: "post" }
    );
  };

  const handleCancel = () => {
    navigate("/app");
  };

  // Pagination navigation handler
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

  // Search input change handler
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

  // Determine message for info banner dynamically based on scope selection
  const infoBannerMessage = scope === "all"
    ? "This lock will apply to all products in your store and new products added in the future."
    : `This lock will apply only to the ${selectedProductIds.length} selected product(s) in your store.`;

  return (
    <div className={styles.pageContainer}>
      {/* Top Header / Navigation Section */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <BackButton to="/app" />
          <div className={styles.titleGroup}>
            <h1 className={styles.pageTitle}>Create lock</h1>
            <p className={styles.pageSubtitle}>
              Create a new lock to control who can see prices or products.
            </p>
          </div>
        </div>

        <div className={styles.headerRight}>
          <div className={styles.actionRow}>
            <Button variant="secondary" onClick={handleCancel}>
              Cancel
            </Button>
            <div className={styles.splitButtonContainer}>
              <button
                type="button"
                className={styles.splitMainButton}
                onClick={handleSaveAndActivate}
              >
                Save and activate
              </button>
              <button
                type="button"
                className={styles.splitArrowButton}
                onClick={handleSaveAndActivate}
                aria-label="More save options"
              >
                <ChevronDownIcon />
              </button>
            </div>
          </div>
          <a href="#draft" onClick={handleSaveDraft} className={styles.draftLink}>
            Save draft
          </a>
        </div>
      </header>

      {/* Main Form Container Card */}
      <main className={styles.main}>
        <div className={styles.formCard}>
          {/* 1. Lock name field */}
          <FormSection
            label="Lock name"
            helperText="Give your lock a clear name."
            showDivider={true}
          >
            <div className={styles.inputContainer}>
              <input
                type="text"
                className={styles.textInput}
                value={lockName}
                onChange={(e) => {
                  if (e.target.value.length <= 50) {
                    setLockName(e.target.value);
                  }
                }}
                placeholder="Wholesale Price Lock"
                maxLength={50}
              />
              <span className={styles.counter}>{lockName.length}/50</span>
            </div>
          </FormSection>

          {/* 2. What do you want to protect? toggle */}
          <FormSection
            label="What do you want to protect?"
            helperText="Choose what to hide from unauthorized visitors."
            showDivider={true}
          >
            <ProtectionTypeToggle
              value={protectionType}
              onChange={setProtectionType}
            />
          </FormSection>

          {/* 3. Scope selector */}
          <FormSection
            label="Scope"
            helperText="Choose the products this lock applies to."
            showDivider={true}
          >
            <div className={styles.scopeContainer}>
              <ScopeSelector
                value={scope}
                onChange={setScope}
              />
              {scope === "selected" && (
                <div className={styles.selectedProductsAction}>
                  <div className={styles.selectedCountText}>
                    {selectedProductIds.length === 0
                      ? "No products selected yet."
                      : `${selectedProductIds.length} product(s) selected.`}
                  </div>
                  <button
                    type="button"
                    className={styles.selectProductsButton}
                    onClick={() => setModalOpen(true)}
                  >
                    Select products
                  </button>
                </div>
              )}
            </div>
          </FormSection>

          {/* 4. Who gets access? selector */}
          <FormSection
            label="Who gets access?"
            helperText="Select who can view the protected content."
            showDivider={true}
          >
            <AccessSelector
              value={accessType}
              onChange={setAccessType}
            />
          </FormSection>

          {/* 5. Customer tag input / dropdown (shown only if "Customer tag" is selected) */}
          {accessType === "customer_tag" && (
            <FormSection
              label="Customer tag"
              helperText="Customers with this tag will be able to view."
              showDivider={true}
            >
              <CustomerTagDropdown
                value={selectedCustomerTag}
                onChange={setSelectedCustomerTag}
              />
            </FormSection>
          )}

          {/* 6. Unauthorized experience section (Replace price dropdown + Message field) */}
          <UnauthorizedExperienceSection
            experienceValue={unauthorizedExperience}
            onChangeExperience={setUnauthorizedExperience}
            messageValue={unauthorizedMessage}
            onChangeMessage={setUnauthorizedMessage}
          />

          {/* 7. Info banner at the bottom */}
          <div className={styles.bannerContainer}>
            <InfoBanner message={infoBannerMessage} />
          </div>
        </div>
      </main>

      {/* Select Products Modal Overlay */}
      <ProductSelectionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSelectProducts={(ids) => {
          setSelectedProductIds(ids);
          setModalOpen(false);
        }}
        products={loaderData?.products || []}
        totalCount={loaderData?.totalCount || 0}
        pageInfo={loaderData?.pageInfo || {}}
        onLoadMore={handleLoadMore}
        isLoading={isLoading}
        shopName={loaderData?.shopName || "Store"}
        initialSelectedIds={selectedProductIds}
        currentPage={currentPage}
        onSearch={handleSearch}
      />
    </div>
  );
}
