import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import { requireCompletedOnboarding } from "../services/onboarding.server";

export const loader = async ({ request }) => {
  let shopId = "mock-shop.myshopify.com";
  if (process.env.MOCK_AUTH === "true") {
    // If mock auth is enabled, still create/fetch from Neon database for the mock shop
    const onboarding = await requireCompletedOnboarding(shopId, request);
    return {
      apiKey: process.env.SHOPIFY_API_KEY || "mock_api_key",
      onboardingCompleted: Boolean(onboarding.completed),
      shop: shopId,
    };
  }

  const { session } = await authenticate.admin(request);
  shopId = session.shop;

  const onboarding = await requireCompletedOnboarding(shopId, request);

  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    onboardingCompleted: Boolean(onboarding.completed),
    shop: shopId,
  };
};

export default function App() {
  const { apiKey, onboardingCompleted } = useLoaderData();

  return (
    <AppProvider embedded apiKey={apiKey}>
      {onboardingCompleted && (
        <s-app-nav>
          <s-link href="/app/dashboard2">Dashboard</s-link>
          <s-link href="/app/mnglocks">Manage Locks</s-link>
          <s-link href="/app/lock">Create Lock</s-link>
          <s-link href="/app/settings">Settings</s-link>
        </s-app-nav>
      )}
      <Outlet />
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
