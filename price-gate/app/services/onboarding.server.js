import db from "../db.server.js";
import { redirect } from "react-router";

/**
 * Ensures the Shop and Onboarding records exist in the database for the given shopId.
 * @param {string} shopId
 * @returns {Promise<import('@prisma/client').Onboarding>}
 */
export async function getOrCreateOnboarding(shopId) {
  // Ensure Shop exists in database
  await db.shop.upsert({
    where: { id: shopId },
    update: {},
    create: {
      id: shopId,
      domain: shopId,
    },
  });

  // Fetch or create Onboarding record
  let onboarding = await db.onboarding.findUnique({
    where: { shopId },
  });

  if (!onboarding) {
    onboarding = await db.onboarding.create({
      data: {
        shopId,
        themeEditorOpened: false,
        completed: false,
      },
    });
  }

  return onboarding;
}

/**
 * Validates onboarding state and redirects if necessary:
 * - If onboarding is incomplete and current page is NOT /app/onboarding -> redirects to /app/onboarding
 * - If onboarding is complete and current page IS /app/onboarding -> redirects to /app/dashboard2
 * @param {string} shopId
 * @param {Request} request
 * @returns {Promise<import('@prisma/client').Onboarding>}
 */
export async function requireCompletedOnboarding(shopId, request) {
  const onboarding = await getOrCreateOnboarding(shopId);

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, "");
  const isOnboardingRoute = pathname === "/app/onboarding";

  if (!onboarding.completed && !isOnboardingRoute) {
    throw redirect(`/app/onboarding${url.search}`);
  }

  if (onboarding.completed && isOnboardingRoute) {
    throw redirect(`/app/lock${url.search}`);
  }

  return onboarding;
}
