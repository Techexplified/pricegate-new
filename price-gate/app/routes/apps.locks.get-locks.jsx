import { data as json } from "@shopify/remix-oxygen";
import prisma from "../db.server";

export async function loader({ request }) {
  const url = new URL(request.url);
  const shopDomain = url.searchParams.get("shop");
  
  if (!shopDomain) {
    return json({ error: "Missing shop parameter" }, { status: 400 });
  }
  
  try {
    // 1. Fetch app settings for this shop
    const settings = await prisma.appSettings.findUnique({
      where: { shopId: shopDomain },
    });
    
    // 2. If app is disabled, return empty locks array
    if (settings && !settings.appEnabled) {
      return json(
        { locks: [], appEnabled: false },
        {
          headers: {
            "Cache-Control": "public, max-age=300",
          },
        }
      );
    }
    
    // 3. Fetch active locks for this shop
    const locks = await prisma.lock.findMany({
      where: {
        shop: { domain: shopDomain },
        status: "active",
      },
      include: {
        lockedProducts: true,
      },
    });
    
    // 4. Format locks for storefront consumption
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
      // Use lock's custom message, fall back to default from settings, then to hardcoded default
      unauthorizedMessage:
        lock.unauthorizedMessage ||
        settings?.defaultMessage ||
        "Login to view price",
      evaluationPriority: lock.evaluationPriority,
    }));
    
    // 5. Return locks with cache header
    return json(
      { 
        locks: formattedLocks,
        appEnabled: true,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=300",
        },
      }
    );
  } catch (error) {
    console.error("Price Gate App Proxy error:", error);
    return json(
      { error: "Failed to fetch locks", locks: [], appEnabled: false },
      { status: 500 }
    );
  }
}
