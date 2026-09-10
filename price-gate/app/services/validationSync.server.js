import prisma from "../db.server";

const VALIDATION_FUNCTION_HANDLE = "price-gate-purchase-validation";
const VALIDATION_TITLE = "Price Gate purchase protection";
const LOCKS_CONFIG_NAMESPACE = "$app:price-gate";
const LOCKS_CONFIG_KEY = "locks_config";

function graphqlErrorMessages(payload) {
  return (payload?.errors || [])
    .map((error) => error?.message)
    .filter(Boolean);
}

/**
 * Synchronizes active Price Gate locks and global app status
 * into an app-reserved JSON metafield on an enabled Shopify Validation object.
 * This enables the Shopify Cart & Checkout Validation Function to enforce purchase rules
 * directly on Shopify servers without querying the app's Prisma database.
 *
 * @param {object} admin - Authenticated Shopify GraphQL admin client
 * @param {string} shopDomain - Shopify shop domain (e.g., store.myshopify.com)
 */
export async function syncLocksValidationConfig(admin, shopDomain, options = {}) {
  if (!admin || !shopDomain) {
    console.warn("syncLocksValidationConfig: missing admin client or shop domain");
    return { success: false, error: "Missing admin client or shop domain" };
  }

  // Normalize shop domain
  const cleanShop = shopDomain
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .split(":")[0]
    .toLowerCase()
    .trim();

  try {
    // 1. Fetch settings, including the Shopify Validation object ID. Settings
    // normally exist before a lock is created; create them defensively here so
    // the validation ID can always be retained after first activation.
    let settings = await prisma.appSettings.findFirst({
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

    if (!settings) {
      let shopRecord = await prisma.shop.findFirst({
        where: {
          OR: [
            { id: cleanShop },
            { domain: cleanShop },
          ],
        },
      });

      if (!shopRecord) {
        shopRecord = await prisma.shop.create({
          data: {
            id: cleanShop,
            domain: cleanShop,
          },
        });
      }

      settings = await prisma.appSettings.create({
        data: {
          shopId: shopRecord.id,
          appEnabled: true,
          loggingEnabled: false,
        },
      });
    }

    const isAppEnabled = Boolean(settings.appEnabled);

    // 2. Fetch all active locks with their protected products
    const activeLocks = await prisma.lock.findMany({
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

    // 3. Extract unique required customer tags
    const requiredTags = [
      ...new Set(
        activeLocks
          .filter((l) => l.accessType === "customer_tag")
          .map((l) =>
            l.accessData && typeof l.accessData === "object"
              ? l.accessData.tag
              : null
          )
          .filter(Boolean)
          .map((t) => String(t).trim())
      ),
    ];

    // 4. Format minimal lock data for the function
    const formattedLocks = activeLocks.map((lock) => ({
      id: lock.id,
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
        "Log in with an approved account to purchase protected products.",
      productIds:
        lock.scope === "selected"
          ? lock.lockedProducts.map((lp) => {
              const pId = String(lp.productId).trim();
              return pId.startsWith("gid://shopify/Product/")
                ? pId
                : `gid://shopify/Product/${pId}`;
            })
          : [],
    }));

    const configPayload = {
      enabled: isAppEnabled,
      tags: requiredTags,
      locks: formattedLocks,
    };

    // 5. Activate the Function once for this shop. A deployed Function does
    // nothing until Shopify has a Validation object referencing its handle.
    let validationId = settings.validationId;
    if (!validationId) {
      const createResponse = await admin.graphql(
        `
          mutation CreatePriceGateValidation($validation: ValidationCreateInput!) {
            validationCreate(validation: $validation) {
              validation { id }
              userErrors { field message }
            }
          }
        `,
        {
          variables: {
            validation: {
              title: VALIDATION_TITLE,
              functionHandle: VALIDATION_FUNCTION_HANDLE,
              enable: true,
              blockOnFailure: true,
              metafields: [
                {
                  namespace: LOCKS_CONFIG_NAMESPACE,
                  key: LOCKS_CONFIG_KEY,
                  type: "json",
                  value: JSON.stringify(configPayload),
                },
              ],
            },
          },
        }
      );
      const createJson = await createResponse.json();
      const createGraphqlErrors = graphqlErrorMessages(createJson);
      const createErrors = createJson.data?.validationCreate?.userErrors || [];
      validationId = createJson.data?.validationCreate?.validation?.id;

      if (createGraphqlErrors.length > 0 || createErrors.length > 0 || !validationId) {
        const errors = [
          ...createGraphqlErrors,
          ...createErrors.map((error) => error.message).filter(Boolean),
        ];
        console.error("syncLocksValidationConfig: validationCreate failed", errors);
        return { success: false, errors: errors.length ? errors : ["Validation ID not returned"] };
      }

      settings = await prisma.appSettings.update({
        where: { id: settings.id },
        data: { validationId },
      });
    }

    // 6. Update configuration on both the Validation object and the Shop object
    // Setting it on the Shop allows Liquid templates to render server-side instantly with 0ms flicker.
    let shopGid = null;
    try {
      const shopRes = await admin.graphql(`query GetShopGid { shop { id } }`);
      const shopData = await shopRes.json();
      shopGid = shopData?.data?.shop?.id || null;
    } catch (e) {
      console.warn("syncLocksValidationConfig: Failed to query shop GID:", e);
    }

    const metafieldsToSet = [
      {
        ownerId: validationId,
        namespace: LOCKS_CONFIG_NAMESPACE,
        key: LOCKS_CONFIG_KEY,
        type: "json",
        value: JSON.stringify(configPayload),
      },
    ];

    if (shopGid) {
      metafieldsToSet.push({
        ownerId: shopGid,
        namespace: LOCKS_CONFIG_NAMESPACE,
        key: LOCKS_CONFIG_KEY,
        type: "json",
        value: JSON.stringify(configPayload),
      });
    }

    const metafieldResponse = await admin.graphql(
      `
        mutation SetLocksConfig($metafields: [MetafieldsSetInput!]!) {
          metafieldsSet(metafields: $metafields) {
            metafields {
              id
              key
              namespace
            }
            userErrors {
              field
              message
            }
          }
        }
      `,
      {
        variables: {
          metafields: metafieldsToSet,
        },
      }
    );

    const metafieldJson = await metafieldResponse.json();
    const metafieldGraphqlErrors = graphqlErrorMessages(metafieldJson);
    const userErrors = metafieldJson.data?.metafieldsSet?.userErrors || [];

    if (metafieldGraphqlErrors.length > 0 || userErrors.length > 0) {
      const errors = [
        ...metafieldGraphqlErrors,
        ...userErrors.map((error) => error.message).filter(Boolean),
      ];

      // A validation can disappear after an app-version change or a manual
      // deletion in Shopify. The stored ID is then stale; clear it and create
      // a fresh validation exactly once rather than leaving all new locks
      // impossible to activate.
      const hasMissingOwner = errors.some((message) =>
        /owner does not exist/i.test(String(message))
      );
      if (hasMissingOwner && settings.validationId && !options.retriedStaleValidation) {
        console.warn(
          "syncLocksValidationConfig: stale validation ID; recreating validation"
        );
        await prisma.appSettings.update({
          where: { id: settings.id },
          data: { validationId: null },
        });
        return syncLocksValidationConfig(admin, cleanShop, {
          retriedStaleValidation: true,
        });
      }

      console.error(
        "syncLocksValidationConfig: GraphQL metafield userErrors:",
        errors
      );
      return { success: false, errors };
    }

    return { success: true, payload: configPayload };
  } catch (error) {
    console.error("syncLocksValidationConfig: Exception during sync:", error);
    return { success: false, error: error.message };
  }
}
