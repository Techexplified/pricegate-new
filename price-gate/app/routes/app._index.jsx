import { redirect } from "react-router";
import WelcomeCard from "../components/WelcomeCard/WelcomeCard";
import GettingStartedCard from "../components/GettingStartedCard/GettingStartedCard";
import ProtectionStatusCard from "../components/ProtectionStatusCard/ProtectionStatusCard";
import FeatureCard from "../components/FeatureCard/FeatureCard";
import styles from "./app.dashboard.module.css";

import { authenticate } from "../shopify.server";
import { requireCompletedOnboarding } from "../services/onboarding.server";

export const loader = async ({ request }) => {
  let shopId = "mock-shop.myshopify.com";
  if (process.env.MOCK_AUTH !== "true") {
    const { session } = await authenticate.admin(request);
    shopId = session.shop;
  }

  // Ensures shop and onboarding record exist in Neon DB and redirects to /app/onboarding if incomplete
  await requireCompletedOnboarding(shopId, request);

  const url = new URL(request.url);
  return redirect(`/app/dashboard2${url.search}`);
};

// Feature Card Icons (inline SVGs)
const PriceTagIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
    <line x1="7" y1="7" x2="7.01" y2="7" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

const BoxIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="21 16 12 21 3 16 3 8 12 3 21 8 21 16" />
    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
    <line x1="12" y1="22.08" x2="12" y2="12" />
  </svg>
);

const CartIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="21" r="1" />
    <circle cx="20" cy="21" r="1" />
    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
  </svg>
);

export default function Dashboard() {
  const stepsData = [
    {
      title: "Price Gate installed",
      description: "You've successfully installed Price Gate.",
      status: "completed",
    },
    {
      title: "Create your first lock",
      description: "Add your first access rule to protect your store.",
      status: "pending",
    },
    {
      title: "Configure who gets access",
      description: "Define who can view prices, products, and content.",
      status: "pending",
    },
    {
      title: "Activate storefront protection",
      description: "Review and activate your lock to go live.",
      status: "pending",
    },
  ];

  const featuresData = [
    {
      title: "Prices",
      description: "Hide prices from unauthorized visitors or specific customer segments.",
      icon: <PriceTagIcon />,
      accentColor: "green",
    },
    {
      title: "Products & Content",
      description: "Restrict access to products, collections, pages and other store content.",
      icon: <BoxIcon />,
      accentColor: "purple",
    },
    {
      title: "Purchasing",
      description: "Prevent unauthorized customers from adding to cart or completing checkout.",
      icon: <CartIcon />,
      accentColor: "orange",
    },
  ];

  return (
    <div className={styles.container}>
      {/* Title Header */}
      <header className={styles.header}>
        <h1 className={styles.pageTitle}>Dashboard</h1>
      </header>

      {/* Main Layout Stack */}
      <main className={styles.main}>
        {/* Row 1: Hero Welcome Card */}
        <section className={styles.welcomeSection}>
          <WelcomeCard />
        </section>

        {/* Row 2: Two-column Status and Checklist */}
        <section className={styles.statusRow}>
          <div className={styles.statusGrid}>
            <GettingStartedCard steps={stepsData} />
            <ProtectionStatusCard />
          </div>
        </section>

        {/* Row 3: Feature Protection Sections */}
        <section className={styles.featuresSection}>
          <h2 className={styles.sectionTitle}>What you can protect with Price Gate</h2>
          <div className={styles.featuresGrid}>
            {featuresData.map((feature, idx) => (
              <FeatureCard
                key={idx}
                title={feature.title}
                description={feature.description}
                icon={feature.icon}
                accentColor={feature.accentColor}
              />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
