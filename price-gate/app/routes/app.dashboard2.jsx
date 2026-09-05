import { useLoaderData, useNavigate } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import Button from "../components/Button/Button";
import InfoBanner from "../components/InfoBanner/InfoBanner";
import MetricCard from "../components/MetricCard/MetricCard";
import ProtectedProductsCard from "../components/ProtectedProductsCard/ProtectedProductsCard";
import RecentLocksTable from "../components/RecentLocksTable/RecentLocksTable";
import styles from "./app.dashboard2.module.css";

import { requireCompletedOnboarding } from "../services/onboarding.server";

export async function loader({ request }) {
  const { session, admin } = await authenticate.admin(request);
  await requireCompletedOnboarding(session.shop, request);
  
  // Fetch app settings for this shop
  const settings = await prisma.appSettings.findFirst({
    where: {
      OR: [
        { shopId: session.shop },
        { shop: { domain: session.shop } },
        { shop: { id: session.shop } },
      ],
    },
  });
  const appEnabled = settings ? settings.appEnabled : true;

  // Fetch all locks for this shop
  const locks = await prisma.lock.findMany({
    where: {
      OR: [
        { shopId: session.shop },
        { shop: { domain: session.shop } },
        { shop: { id: session.shop } },
      ],
    },
    include: {
      lockedProducts: true,
    },
    orderBy: { updatedAt: 'desc' },
  });
  
  // Get total products count from Shopify API
  let totalProducts = 0;
  try {
    const countResponse = await admin.graphql(`
      query GetProductCount {
        products(first: 1) {
          totalCount
        }
      }
    `);
    const countJson = await countResponse.json();
    totalProducts = countJson.data?.products?.totalCount || 0;
  } catch (error) {
    console.error("Failed to fetch product count:", error);
  }

  // Map to mock structure format for the UI
  const formattedLocks = locks.map(l => ({
    id: l.id,
    name: l.name,
    description: l.description,
    protectionType: l.protectionType,
    scope: l.scope,
    scopeData: l.scope === "selected" ? { selectedCount: l.lockedProducts?.length || 0 } : null,
    accessType: l.accessType,
    accessData: l.accessData,
    status: l.status,
    updatedAt: l.updatedAt instanceof Date ? l.updatedAt.toISOString().split('T')[0] : l.updatedAt,
  }));

  // Derive metrics from real data
  const rawActiveLocks = formattedLocks.filter(l => l.status === 'active');
  const activeLockCount = appEnabled ? rawActiveLocks.length : 0;
  const draftLockCount = formattedLocks.filter(l => l.status === 'draft').length;
  
  // Protected products logic
  const hasAllProductsLock = appEnabled && formattedLocks.some(l => l.scope === 'all' && l.status === 'active');
  const selectedProductIds = new Set(
    appEnabled
      ? locks
          .filter(l => l.status === 'active' && l.scope === 'selected')
          .flatMap(l => l.lockedProducts || [])
          .map(lp => lp.productId)
      : []
  );
  const protectedProductsInfo = {
    isAll: hasAllProductsLock,
    count: hasAllProductsLock ? null : selectedProductIds.size,
    totalProducts,
  };
  
  // Protected customers
  const activeLocks = appEnabled ? rawActiveLocks : [];
  const tags = [...new Set(
    activeLocks
      .filter(l => l.accessType === 'customer_tag')
      .map(l => l.accessData?.tag)
      .filter(Boolean)
  )];
  const protectedCustomers = !appEnabled
    ? 'Disabled'
    : activeLocks.length === 0
    ? 'All'
    : tags.length === 0
    ? 'Logged-in only'
    : tags.length === 1
    ? tags[0].charAt(0).toUpperCase() + tags[0].slice(1)
    : 'Multiple';
  
  // Recent locks (already sorted descending)
  const recentLocks = formattedLocks.slice(0, 3);
  
  return {
    appEnabled,
    locks: formattedLocks,
    activeLockCount,
    draftLockCount,
    protectedProductsInfo,
    protectedCustomers,
    recentLocks
  };
}


// SVG Icons
const LockIconBadge = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const ClipboardIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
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

const EmptyStateIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <line x1="8" y1="12" x2="16" y2="12" />
  </svg>
);

export default function Dashboard2Page() {
  const { locks, recentLocks, activeLockCount, draftLockCount, protectedProductsInfo, protectedCustomers, appEnabled } = useLoaderData();
  const navigate = useNavigate();

  const handleCreateLock = () => {
    navigate("/app/lock");
  };

  const handleViewAllLocks = (e) => {
    e.preventDefault();
    navigate("/app/mnglocks");
  };

  const locksCount = locks.length;
  const shownLocksCount = Math.min(3, locksCount);

  return (
    <div className={styles.pageContainer}>
      <main className={styles.main}>
        {/* Banner if app is disabled */}
        {!appEnabled && (
          <div style={{ marginBottom: "20px" }}>
            <InfoBanner
              title="Price Gate is disabled in Settings"
              message="All storefront locks are paused. Enable Price Gate in Settings to activate your locks on the store."
              linkText="Go to Settings"
              linkHref="/app/settings"
              linkExternal={false}
            />
          </div>
        )}

        {/* Welcome Hero Section */}
        <section className={styles.welcomeHero}>
          <div className={styles.heroLeft}>
            <h1 className={styles.heroTitle}>Welcome to Price Gate 👋</h1>
            <p className={styles.heroSubtext}>
              Control who can see your store&apos;s prices, products and purchase from your store.
            </p>
          </div>
          <div className={styles.heroRight}>
            <Button variant="primary" onClick={handleCreateLock}>
              + Create lock
            </Button>
          </div>
        </section>

        {/* Metrics Row */}
        <section className={styles.metricsGrid}>
          {/* Card 1: Active locks */}
          <MetricCard
            icon={<LockIconBadge />}
            title="Active locks"
            value={String(activeLockCount)}
            subtext={!appEnabled ? "App disabled in Settings" : "Currently active"}
            badgeColor={!appEnabled ? "gray" : "blue"}
          />

          {/* Card 2: Draft locks */}
          <MetricCard
            icon={<ClipboardIcon />}
            title="Draft locks"
            value={String(draftLockCount)}
            subtext="Not yet activated"
            badgeColor="purple"
          />

          {/* Card 3: Protected products (Clickable special card) */}
          <ProtectedProductsCard
            isAll={protectedProductsInfo.isAll}
            count={protectedProductsInfo.count}
            totalProducts={protectedProductsInfo.totalProducts}
          />

          {/* Card 4: Protected customers */}
          <MetricCard
            icon={<PeopleIcon />}
            title="Protected customers"
            value={protectedCustomers}
            subtext={
              protectedCustomers === "All"
                ? "No restrictions"
                : protectedCustomers === "Logged-in only"
                ? "Logged-in customers only"
                : protectedCustomers === "Multiple"
                ? "Various tags"
                : "Via customer tags"
            }
            badgeColor="orange"
          />
        </section>

        {/* Recent Locks Section / Card */}
        <section className={styles.recentLocksCard}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Recent locks</h2>
            <a
              href="/app/mnglocks"
              onClick={handleViewAllLocks}
              className={styles.viewAllLink}
            >
              View all locks →
            </a>
          </div>

          {locksCount === 0 ? (
            <div className={styles.noDataContainer}>
              <div className={styles.noDataIconWrapper}>
                <EmptyStateIcon />
              </div>
              <h3 className={styles.noDataTitle}>No locks created yet</h3>
              <a
                href="/app/lock"
                onClick={(e) => {
                  e.preventDefault();
                  handleCreateLock();
                }}
                className={styles.noDataCta}
              >
                Create your first lock →
              </a>
            </div>
          ) : (
            <>
              <RecentLocksTable locks={recentLocks} />
              <div className={styles.cardFooter}>
                <span className={styles.paginationText}>
                  Showing 1 to {shownLocksCount} of {locksCount} locks
                </span>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
