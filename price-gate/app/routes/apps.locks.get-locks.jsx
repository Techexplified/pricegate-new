import { data as json } from "@shopify/remix-oxygen";
import prisma from "../db.server";

export async function loader({ request }) {
  const url = new URL(request.url);
  const shopParam = url.searchParams.get("shop");
  
  if (!shopParam) {
    return json(
      { error: "Missing shop parameter", locks: [], appEnabled: false },
      {
        status: 400,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
          "Pragma": "no-cache",
          "Expires": "0",
        },
      }
    );
  }

  // Normalize shop domain (remove protocol, ports, trailing slashes)
  const cleanShop = shopParam
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .split(":")[0]
    .toLowerCase()
    .trim();

  try {
    // 1. Fetch app settings for this shop
    const settings = await prisma.appSettings.findFirst({
      where: {
        OR: [
          { shopId: cleanShop },
          { shopId: { contains: cleanShop } },
          { shop: { domain: cleanShop } },
          { shop: { domain: { contains: cleanShop } } },
          { shop: { id: cleanShop } },
        ],
      },
    });

    const isAppEnabled = settings ? Boolean(settings.appEnabled) : true;

    // 2. If app is disabled, return empty locks immediately (all prices/products show normally)
    if (!isAppEnabled) {
      return json(
        {
          locks: [],
          appEnabled: false,
        },
        {
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
            "Pragma": "no-cache",
            "Expires": "0",
          },
        }
      );
    }

    // 3. Fetch active locks for this shop
    const locks = await prisma.lock.findMany({
      where: {
        OR: [
          { shopId: cleanShop },
          { shop: { domain: cleanShop } },
          { shop: { domain: { contains: cleanShop } } },
          { shop: { id: cleanShop } },
        ],
        status: "active",
      },
      include: {
        lockedProducts: true,
      },
    });

    // 4. Format locks - use default message as fallback
    const formattedLocks = locks.map((lock) => ({
      id: lock.id,
      protectionType: lock.protectionType,
      scope: lock.scope,
      selectedProductIds:
        lock.scope === "selected"
          ? lock.lockedProducts.map((lp) => lp.productId)
          : [],
      accessType: lock.accessType,
      accessData: lock.accessData,
      unauthorizedExperience: lock.unauthorizedExperience,
      // Priority: lock's custom message → default from settings → hardcoded fallback
      unauthorizedMessage:
        lock.unauthorizedMessage ||
        settings?.defaultMessage ||
        "Login to view price",
      evaluationPriority: lock.evaluationPriority,
    }));

    // 5. Return active locks with no-cache headers for instant updates
    return json(
      {
        locks: formattedLocks,
        appEnabled: true,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
          "Pragma": "no-cache",
          "Expires": "0",
        },
      }
    );
  } catch (error) {
    console.error("Price Gate App Proxy error:", error);
    return json(
      { error: "Failed to fetch locks", locks: [], appEnabled: false },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
          "Pragma": "no-cache",
          "Expires": "0",
        },
      }
    );
  }
}
