import { useState } from "react";
import { useNavigate, useLoaderData, useNavigation, useSearchParams, useSubmit, useActionData, redirect } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { syncLocksValidationConfig } from "../services/validationSync.server";
import { validateLockInput } from "../services/lockInputValidation.server";
import Button from "../components/Button/Button";
import BackButton from "../components/BackButton/BackButton";
import FormSection from "../components/FormSection/FormSection";
import ScopeSelector from "../components/ScopeSelector/ScopeSelector";
import AccessSelector from "../components/AccessSelector/AccessSelector";
import CustomerTagDropdown from "../components/CustomerTagDropdown/CustomerTagDropdown";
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
  let shop = await db.shop.findFirst({
    where: {
      OR: [
        { id: shopId },
        { domain: shopId },
      ],
    },
  });

  if (!shop) {
    shop = await db.shop.create({
      data: {
        id: shopId,
        domain: shopId,
      },
    });
  }

  const uniqueProductIds = Array.isArray(data.selectedProductIds)
    ? [...new Set(data.selectedProductIds.map(String))]
    : [];
  const requiredTag =
    data.accessType === "customer_tag"
      ? String(data.selectedCustomerTag || "").trim()
      : "";

  const validationError = validateLockInput({
    scope: data.scope,
    accessType: data.accessType,
    status: "active",
    selectedProductIds: uniqueProductIds,
    requiredTag,
  });
  if (validationError) return { error: validationError };

  // Create the Lock
  const createdLock = await db.lock.create({
    data: {
      shopId: shop.id,
      name: data.lockName || "Untitled Lock",
      scope: data.scope || "all",
      accessType: data.accessType || "logged_in",
      accessData: data.accessType === "customer_tag" ? { tag: requiredTag } : {},
      customMessage:
        data.customMessage ||
        "Please log in with an authorized account to purchase this product.",
      status: "active",
      lockedProducts: {
        create:
          data.scope === "selected" && uniqueProductIds.length > 0
            ? uniqueProductIds.map((productId) => ({
                productId,
              }))
            : [],
      },
    },
  });

  // Synchronize active locks with Shopify Cart Validation Function configuration
  const syncResult = await syncLocksValidationConfig(admin, shopId);
  if (!syncResult.success) {
    // A creation either becomes active in Shopify or is removed. There is no
    // hidden draft state that could make the UI and storefront disagree.
    await db.lock.delete({ where: { id: createdLock.id } });
    await syncLocksValidationConfig(admin, shopId);
    const syncDetail = Array.isArray(syncResult.errors)
      ? syncResult.errors.join(" ")
      : syncResult.error;
    return {
      error: syncDetail
        ? `Checkout protection could not be activated: ${syncDetail}`
        : "Checkout protection could not be activated, so the lock was not saved. Try again.",
    };
  }

  return redirect("/app/dashboard2");
};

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
  const actionData = useActionData();
  const navigation = useNavigation();
  const [searchParams, setSearchParams] = useSearchParams();
  const submit = useSubmit();

  // Local state for all fields
  const [lockName, setLockName] = useState("");
  const [scope, setScope] = useState("all");
  const [accessType, setAccessType] = useState("customer_tag");
  const [selectedCustomerTag, setSelectedCustomerTag] = useState("wholesale");
  const [customMessage, setCustomMessage] = useState("Please log in with an authorized account to purchase this product.");

  // Modal triggering and selected products tracking
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState([]);

  // Check navigation loading state for async pagination/search indicator
  const isLoading = navigation.state === "loading";
  const isSubmitting = navigation.state === "submitting" || (navigation.state === "loading" && navigation.formMethod === "POST");
  const currentPage = parseInt(searchParams.get("page") || "1", 10);

  const handleSaveAndActivate = () => {
    if (isSubmitting) return;
    submit(
      {
        lockName,
        scope,
        selectedProductIds: JSON.stringify(scope === "selected" ? selectedProductIds : []),
        accessType,
        selectedCustomerTag: accessType === "customer_tag" ? selectedCustomerTag.trim() : "",
        customMessage,
        status: "active",
      },
      { method: "post", action: "/app/lock" }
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
    ? "This lock will block unauthorized checkout for all products in your store and new products added in the future."
    : `This lock will block unauthorized checkout for the ${selectedProductIds.length} selected product(s) in your store.`;

  return (
    <div className={styles.pageContainer}>
      {/* Top Header / Navigation Section */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <BackButton to="/app" />
          <div className={styles.titleGroup}>
            <h1 className={styles.pageTitle}>Create lock</h1>
            <p className={styles.pageSubtitle}>
              Create a new lock to control who can checkout and purchase products.
            </p>
          </div>
        </div>

        <div className={styles.headerRight}>
          <div className={styles.actionRow}>
            <Button variant="secondary" onClick={handleCancel}>
              Cancel
            </Button>
            <button
              type="button"
              className={styles.splitMainButton}
              onClick={handleSaveAndActivate}
              disabled={isSubmitting}
            >
              {isSubmitting ? "Activating..." : "Save and activate"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Form Container Card */}
      <main className={styles.main}>
        {actionData?.error && (
          <div className={styles.errorBanner} role="alert">
            {actionData.error}
          </div>
        )}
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
                placeholder="Wholesale Purchase Lock"
                maxLength={50}
              />
              <span className={styles.counter}>{lockName.length}/50</span>
            </div>
          </FormSection>

          {/* 2. Scope selector */}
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

          {/* 3. Who gets access? selector */}
          <FormSection
            label="Who can checkout?"
            helperText="Select who is authorized to checkout and purchase."
            showDivider={true}
          >
            <AccessSelector
              value={accessType}
              onChange={setAccessType}
            />
          </FormSection>

          {/* 4. Customer tag input / dropdown (shown only if "Customer tag" is selected) */}
          {accessType === "customer_tag" && (
            <FormSection
              label="Customer tag"
              helperText="Customers with this tag will be able to purchase."
              showDivider={true}
            >
              <CustomerTagDropdown
                value={selectedCustomerTag}
                onChange={setSelectedCustomerTag}
              />
            </FormSection>
          )}

          {/* 5. Checkout button message & storefront preview */}
          <FormSection
            label="Checkout message"
            helperText="This message and a login button will replace the Add to Cart / Checkout buttons for unauthorized customers."
            showDivider={true}
          >
            <div className={styles.inputContainer}>
              <input
                type="text"
                className={styles.textInput}
                value={customMessage}
                onChange={(e) => {
                  if (e.target.value.length <= 150) {
                    setCustomMessage(e.target.value);
                  }
                }}
                placeholder="Please log in with an authorized account to purchase this product."
                maxLength={150}
              />
              <span className={styles.counter}>{customMessage.length}/150</span>
            </div>
            <div className={styles.previewBox}>
              <span className={styles.previewLabel}>Storefront Button Preview:</span>
              <div className={styles.previewCard}>
                <div className={styles.previewMessage}>
                  🔒 {customMessage || "Please log in with an authorized account to purchase this product."}
                </div>
                <button type="button" className={styles.previewLoginBtn} onClick={(e) => e.preventDefault()}>
                  Log in to purchase
                </button>
              </div>
            </div>
          </FormSection>

          {/* 6. Info banner at the bottom */}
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
