import { authenticate } from "../shopify.server";
import db from "../db.server";

export async function loader({ request }) {
  let shopDomain = null;
  try {
    const { session } = await authenticate.public.appProxy(request);
    shopDomain = session?.shop || null;
  } catch {
    // Never trust a caller-supplied shop domain. This endpoint is storefront
    // convenience only; checkout enforcement is performed by the Function.
    return new Response(JSON.stringify({ enabled: false, locks: [] }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!shopDomain) {
    return new Response(JSON.stringify({ enabled: false, locks: [] }), {
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  const cleanShop = shopDomain
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .split(":")[0]
    .toLowerCase()
    .trim();

  // Check if app is enabled for this shop
  const settings = await db.appSettings.findFirst({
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

  const appEnabled = settings ? Boolean(settings.appEnabled) : true;
  if (!appEnabled) {
    return new Response(JSON.stringify({ enabled: false, locks: [] }), {
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  // Fetch all active locks
  const activeLocks = await db.lock.findMany({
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

  const formattedLocks = activeLocks.map((lock) => ({
    id: lock.id,
    name: lock.name,
    scope: lock.scope,
    accessType: lock.accessType,
    requiredTag:
      lock.accessType === "customer_tag" &&
      lock.accessData &&
      typeof lock.accessData === "object"
        ? lock.accessData.tag
        : null,
    customMessage:
      lock.customMessage ||
      "Please log in with an authorized account to purchase this product.",
    productIds:
      lock.scope === "selected"
        ? lock.lockedProducts.map((lp) => {
            const pId = String(lp.productId).trim();
            return pId.replace(/^gid:\/\/shopify\/Product\//i, "");
          })
        : [],
  }));

  return new Response(
    JSON.stringify({
      enabled: true,
      shop: cleanShop,
      locks: formattedLocks,
    }),
    {
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    }
  );
}
