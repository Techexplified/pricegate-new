export interface LockConfigItem {
  id: string;
  scope: "all" | "selected" | string;
  accessType: "logged_in" | "customer_tag" | string;
  requiredTag?: string | null;
  productIds?: string[];
}

export interface LocksConfigPayload {
  enabled?: boolean;
  tags?: string[];
  locks?: LockConfigItem[];
}

export interface CartLineMerchandiseVariant {
  __typename?: string;
  id?: string;
  product?: {
    id: string;
  };
}

export interface CartLineItem {
  id?: string;
  quantity?: number;
  merchandise?: CartLineMerchandiseVariant;
}

export interface HasTagItem {
  tag: string;
  hasTag: boolean;
}

export interface CartValidationsGenerateRunInput {
  cart: {
    buyerIdentity?: {
      isAuthenticated?: boolean;
      customer?: {
        id?: string;
        hasTags?: HasTagItem[];
      } | null;
    } | null;
    lines: CartLineItem[];
  };
  shop?: {
    metafield?: {
      value?: string | null;
    } | null;
  } | null;
  validation?: {
    metafield?: {
      value?: string | null;
    } | null;
  } | null;
}

export interface ValidationError {
  message: string;
  target: string;
}

export interface CartValidationsGenerateRunResult {
  operations: Array<{
    validationAdd: {
      errors: ValidationError[];
    };
  }>;
}

function normalizeId(id?: string | null): string {
  if (!id) return "";
  return String(id).trim().replace(/^gid:\/\/shopify\/Product\//i, "");
}

function normalizeTag(tag?: string | null): string {
  if (!tag) return "";
  return tag.trim().toLowerCase();
}

export function cartValidationsGenerateRun(
  input: CartValidationsGenerateRunInput
): CartValidationsGenerateRunResult {
  // Read and parse locks configuration from validation or shop metafield
  const rawConfig =
    input.validation?.metafield?.value ||
    input.shop?.metafield?.value;

  if (!rawConfig) {
    return { operations: [] };
  }

  let config: LocksConfigPayload;
  try {
    config = JSON.parse(rawConfig);
  } catch (error) {
    console.error("Failed to parse Price Gate locks config metafield:", error);
    return { operations: [] };
  }

  // If app is globally disabled or has no active locks configured, allow all purchases
  if (config.enabled === false || !Array.isArray(config.locks) || config.locks.length === 0) {
    return { operations: [] };
  }

  // Extract buyer authentication and tag attributes
  const buyerIdentity = input.cart?.buyerIdentity;
  const customer = buyerIdentity?.customer;
  const isAuthenticated = Boolean(buyerIdentity?.isAuthenticated || customer);

  const customerTags = new Set<string>();
  if (customer && Array.isArray(customer.hasTags)) {
    for (const item of customer.hasTags) {
      if (item && item.hasTag && item.tag) {
        customerTags.add(normalizeTag(item.tag));
      }
    }
  }

  const lines = Array.isArray(input.cart?.lines) ? input.cart.lines : [];
  let isCartBlocked = false;

  for (const line of lines) {
    const merchandise = line.merchandise;
    const productId =
      merchandise && merchandise.product && typeof merchandise.product.id === "string"
        ? merchandise.product.id
        : null;

    const cleanProductId = normalizeId(productId);

    // Find all locks that apply to this product
    const applicableLocks = config.locks.filter((lock) => {
      if (lock.scope === "all") {
        return true;
      }
      if (lock.scope === "selected" && Array.isArray(lock.productIds)) {
        return lock.productIds.some((pId) => normalizeId(pId) === cleanProductId);
      }
      return false;
    });

    if (applicableLocks.length === 0) {
      continue; // No locks on this item
    }

    // Customer must satisfy EVERY applicable lock (conflict resolution: satisfy all)
    let passesAllLocks = true;

    for (const lock of applicableLocks) {
      if (lock.accessType === "logged_in") {
        if (!isAuthenticated) {
          passesAllLocks = false;
          break;
        }
      } else if (lock.accessType === "customer_tag") {
        if (!isAuthenticated) {
          passesAllLocks = false;
          break;
        }
        const requiredTag = normalizeTag(lock.requiredTag);
        if (!requiredTag || !customerTags.has(requiredTag)) {
          passesAllLocks = false;
          break;
        }
      }
    }

    if (!passesAllLocks) {
      isCartBlocked = true;
      break;
    }
  }

  if (isCartBlocked) {
    return {
      operations: [
        {
          validationAdd: {
            errors: [
              {
                message: "Log in with an approved account to purchase protected products.",
                target: "$.cart",
              },
            ],
          },
        },
      ],
    };
  }

  return { operations: [] };
}