import { useState, useEffect } from "react";
import { useLoaderData, useFetcher, useSubmit, useRouteError, redirect } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getOrCreateOnboarding } from "../services/onboarding.server";
import styles from "./app.onboarding.module.css";

// SVG Icons
const EyeOffIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

const LockIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const UsersIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const TagIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
    <line x1="7" y1="7" x2="7.01" y2="7" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

const ShieldCheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <polyline points="9 12 11 14 15 10" />
  </svg>
);

const ShoppingBagIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
    <line x1="3" y1="6" x2="21" y2="6" />
    <path d="M16 10a4 4 0 0 1-8 0" />
  </svg>
);

const CheckCircleIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <polyline points="9 12 11 14 15 9" />
  </svg>
);

const ArrowRightIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="5" y1="12" x2="19" y2="12" />
    <polyline points="12 5 19 12 12 19" />
  </svg>
);

const ExternalLinkIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </svg>
);

const TshirtIcon = () => (
  <svg viewBox="0 0 120 120" width="80" height="80" fill="none">
    <path
      d="M35 25 L48 35 C52 38 68 38 72 35 L85 25 L102 38 L90 52 L82 46 L82 95 C82 97 80 99 78 99 L42 99 C40 99 38 97 38 95 L38 46 L30 52 L18 38 Z"
      fill="#DBEAFE"
      stroke="#93C5FD"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);

// Loader: fetch onboarding status for current shop
export const loader = async ({ request }) => {
  let shopId = "mock-shop.myshopify.com";
  try {
    const { session } = await authenticate.admin(request);
    shopId = session.shop;
  } catch (error) {
    if (process.env.NODE_ENV !== "development" && process.env.MOCK_AUTH !== "true") {
      throw error;
    }
  }

  // Ensures shop and onboarding record exist in Neon DB
  const onboarding = await getOrCreateOnboarding(shopId);

  // If already completed, redirect to /app/lock
  if (onboarding.completed) {
    const url = new URL(request.url);
    return redirect(`/app/lock${url.search}`);
  }

  return {
    shop: shopId,
    themeEditorOpened: onboarding.themeEditorOpened,
    completed: onboarding.completed,
  };
};

// Action: handle theme editor trigger and onboarding completion
export const action = async ({ request }) => {
  let shopId = "mock-shop.myshopify.com";
  try {
    const { session } = await authenticate.admin(request);
    shopId = session.shop;
  } catch (error) {
    if (process.env.NODE_ENV !== "development" && process.env.MOCK_AUTH !== "true") {
      throw error;
    }
  }

  let data = {};
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await request.json();
  } else {
    const formData = await request.formData();
    data = Object.fromEntries(formData);
  }

  if (data.actionType === "open_theme_editor") {
    await db.onboarding.upsert({
      where: { shopId },
      update: {
        themeEditorOpened: true,
      },
      create: {
        shopId,
        themeEditorOpened: true,
        completed: false,
      },
    });
    return { success: true, themeEditorOpened: true };
  }

  if (data.actionType === "complete_onboarding") {
    await db.onboarding.upsert({
      where: { shopId },
      update: {
        completed: true,
        completedAt: new Date(),
      },
      create: {
        shopId,
        themeEditorOpened: true,
        completed: true,
        completedAt: new Date(),
      },
    });
    const url = new URL(request.url);
    return redirect(`/app/lock${url.search}`);
  }

  return { success: true };
};

export default function OnboardingPage() {
  const loaderData = useLoaderData();
  const fetcher = useFetcher();
  const submit = useSubmit();

  const shop = loaderData?.shop || "";
  const [themeEditorOpened, setThemeEditorOpened] = useState(
    loaderData?.themeEditorOpened || false
  );

  useEffect(() => {
    if (loaderData?.themeEditorOpened) {
      setThemeEditorOpened(true);
    }
  }, [loaderData?.themeEditorOpened]);

  // Handle clicking "Go to theme editor"
  const handleOpenThemeEditor = () => {
    const cleanShop = (shop || "").replace(/^https?:\/\//, "");
    const shopHandle = cleanShop.replace(".myshopify.com", "");
    const themeEditorUrl = `https://admin.shopify.com/store/${shopHandle}/themes/current/editor?context=apps`;

    // In Shopify App Bridge embedded iframe, use shopify.open if available, fallback to window.open
    if (typeof window !== "undefined" && window.shopify && typeof window.shopify.open === "function") {
      window.shopify.open(themeEditorUrl, "_blank");
    } else {
      window.open(themeEditorUrl, "_blank");
    }

    setThemeEditorOpened(true);
    fetcher.submit(
      { actionType: "open_theme_editor" },
      { method: "post", encType: "application/json" }
    );
  };

  // Handle clicking "Create your first lock"
  const handleCreateLock = () => {
    if (!themeEditorOpened) return;
    submit(
      { actionType: "complete_onboarding" },
      { method: "post", encType: "application/json" }
    );
  };

  return (
    <div className={styles.container}>
      <div className={styles.contentWrapper}>
        {/* Top Hero Section */}
        <section className={styles.heroSection}>
          {/* Left Column: Heading and 3 Value Props */}
          <div className={styles.heroLeft}>
            <h1 className={styles.heroTitle}>
              Welcome to Price Gate! <span>👋</span>
            </h1>
            <p className={styles.heroSubtitle}>
              Thanks for installing Price Gate. Let&apos;s set up your first lock
              in a few simple steps.
            </p>

            <div className={styles.featuresList}>
              {/* Feature 1 */}
              <div className={styles.featureItem}>
                <div className={styles.featureIconBox}>
                  <ShieldCheckIcon />
                </div>
                <div className={styles.featureInfo}>
                  <div className={styles.featureTitle}>
                    Block unauthorized checkout
                  </div>
                  <div className={styles.featureDescription}>
                    Allow only authorized customers to complete purchases.
                  </div>
                </div>
              </div>

              {/* Feature 2 */}
              <div className={styles.featureItem}>
                <div className={styles.featureIconBox}>
                  <LockIcon />
                </div>
                <div className={styles.featureInfo}>
                  <div className={styles.featureTitle}>
                    Transparent prices, secure checkout
                  </div>
                  <div className={styles.featureDescription}>
                    Prices remain visible while server-side validation blocks orders.
                  </div>
                </div>
              </div>

              {/* Feature 3 */}
              <div className={styles.featureItem}>
                <div className={styles.featureIconBox}>
                  <UsersIcon />
                </div>
                <div className={styles.featureInfo}>
                  <div className={styles.featureTitle}>
                    Flexible access control
                  </div>
                  <div className={styles.featureDescription}>
                    Control checkout permissions by login state or customer tags.
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Visual Mockup with Badges */}
          <div className={styles.heroRight}>
            <div className={styles.decorContainer}>
              <div className={styles.decorDashedCircle} />
              {/* Plant leaf illustration SVG */}
              <svg
                className={styles.leafIllustration}
                width="160"
                height="160"
                viewBox="0 0 160 160"
                fill="none"
              >
                <path
                  d="M40 140 C 60 100, 100 80, 140 60 C 120 100, 80 120, 40 140 Z"
                  fill="#93C5FD"
                />
                <path
                  d="M70 110 C 90 80, 120 70, 150 50 C 130 80, 100 100, 70 110 Z"
                  fill="#60A5FA"
                />
              </svg>
            </div>

            {/* Floating Badges */}
            <div
              className={`${styles.floatingBadge} ${styles.floatingBadgeTopRight}`}
            >
              <span className={styles.floatingIcon}>
                <UsersIcon />
              </span>
              <span className={styles.floatingText}>
                Authorize checkout access
              </span>
            </div>

            <div
              className={`${styles.floatingBadge} ${styles.floatingBadgeBottomLeft}`}
            >
              <span className={styles.floatingIcon}>
                <TagIcon />
              </span>
              <span className={styles.floatingText}>
                Lock specific products or all
              </span>
            </div>

            <div
              className={`${styles.floatingBadge} ${styles.floatingBadgeBottomRight}`}
            >
              <span className={styles.floatingIcon}>
                <ShieldCheckIcon />
              </span>
              <span className={styles.floatingText}>Keep your store secure</span>
            </div>

            {/* Circular Lock Badge at Top-Left */}
            <div className={styles.topLockCircle}>
              <LockIcon />
            </div>

            {/* Main Browser Window Mockup */}
            <div className={styles.mockBrowser}>
              <div className={styles.mockBrowserHeader}>
                <div className={`${styles.mockDot} ${styles.dotRed}`} />
                <div className={`${styles.mockDot} ${styles.dotYellow}`} />
                <div className={`${styles.mockDot} ${styles.dotGreen}`} />
              </div>

              <div className={styles.mockBrowserBody}>
                <div className={styles.mockProductGrid}>
                  {/* Left: T-shirt preview */}
                  <div className={styles.mockProductImage}>
                    <TshirtIcon />
                  </div>

                  {/* Right: Skeleton content */}
                  <div className={styles.mockProductDetails}>
                    <div className={styles.mockSkeletonTitle} />
                    <div className={styles.mockSkeletonText} />
                    <div className={styles.mockSkeletonTextShort} />
                    <div className={styles.mockPriceDots}>
                      <span className={styles.mockPriceDot} />
                      <span className={styles.mockPriceDot} />
                      <span className={styles.mockPriceDot} />
                      <span className={styles.mockPriceDot} />
                    </div>
                  </div>
                </div>

                {/* Login to view price mock button */}
                <div className={styles.mockLoginButton}>
                  <LockIcon />
                  <span>Authorized checkout only</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom Section: 3 Simple Steps Card */}
        <section className={styles.stepsCard}>
          <h2 className={styles.stepsCardTitle}>
            Get started in 3 simple steps
          </h2>

          <div className={styles.stepsRow}>
            {/* Step 1 */}
            <div className={styles.stepItem}>
              <div className={styles.stepIconBox}>
                <ShoppingBagIcon />
              </div>
              <div className={styles.stepContent}>
                <div className={styles.stepHeader}>
                  <span className={styles.stepNumber}>1</span>
                  <span className={styles.stepTitle}>Choose products to lock</span>
                </div>
                <p className={styles.stepDescription}>
                  Select all products or choose specific products to restrict checkout.
                </p>
              </div>
            </div>

            {/* Arrow */}
            <div className={styles.stepArrow}>
              <ArrowRightIcon />
            </div>

            {/* Step 2 */}
            <div className={styles.stepItem}>
              <div className={styles.stepIconBox}>
                <UsersIcon />
              </div>
              <div className={styles.stepContent}>
                <div className={styles.stepHeader}>
                  <span className={styles.stepNumber}>2</span>
                  <span className={styles.stepTitle}>Choose who can purchase</span>
                </div>
                <p className={styles.stepDescription}>
                  Allow purchase using logged-in accounts or customer tags.
                </p>
              </div>
            </div>

            {/* Arrow */}
            <div className={styles.stepArrow}>
              <ArrowRightIcon />
            </div>

            {/* Step 3 */}
            <div className={styles.stepItem}>
              <div className={styles.stepIconBox}>
                <CheckCircleIcon />
              </div>
              <div className={styles.stepContent}>
                <div className={styles.stepHeader}>
                  <span className={styles.stepNumber}>3</span>
                  <span className={styles.stepTitle}>Review &amp; activate</span>
                </div>
                <p className={styles.stepDescription}>
                  Review your rules and activate checkout enforcement.
                </p>
              </div>
            </div>
          </div>

          {/* Action Section */}
          <div className={styles.actionSection}>
            <h3 className={styles.actionHeading}>Ready to protect your store?</h3>
            <div className={styles.buttonGroup}>
              {/* Blue Button: Go to Theme Editor */}
              <button
                type="button"
                className={styles.themeEditorButton}
                onClick={handleOpenThemeEditor}
              >
                <span>Go to theme editor</span>
                <ExternalLinkIcon />
              </button>

              {/* Create Lock Button with Tooltip wrapper */}
              <div className={styles.tooltipWrapper}>
                {!themeEditorOpened && (
                  <div className={styles.tooltipBubble}>
                    go to theme editor to complete onboarding
                  </div>
                )}
                <button
                  type="button"
                  className={`${styles.createLockButton} ${
                    themeEditorOpened
                      ? styles.createLockButtonEnabled
                      : styles.createLockButtonDisabled
                  }`}
                  onClick={handleCreateLock}
                  disabled={!themeEditorOpened}
                >
                  <span>Create your first lock</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
