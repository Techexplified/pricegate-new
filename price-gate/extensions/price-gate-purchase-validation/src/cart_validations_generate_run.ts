export interface LockConfigItem {
  id: string;
  scope: "all" | "selected" | string;
  accessType: "logged_in" | "customer_tag" | string;
  requiredTag?: string | null;
  customMessage?: string | null;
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

const CONFIGURATION_ERROR =
  "Checkout protection is temporarily unavailable. Please contact the store.";

function blockForConfigurationError(): CartValidationsGenerateRunResult {
  return {
    operations: [
      {
        validationAdd: {
          errors: [{ message: CONFIGURATION_ERROR, target: "$.cart" }],
        },
      },
    ],
  };
}

function normalizeId(id?: string | null): string {
  if (!id) return "";
  return String(id).trim().replace(/^gid:\/\/shopify\/Product\//i, "");
}

function normalizeTag(tag?: string | null): string {
  if (!tag) return "";
  return tag.trim().toLowerCase();
}

/**
 * Treat the metafield as untrusted input.  An active Validation must never
 * silently allow checkout because its policy has been damaged or is unknown.
 */
function isValidConfig(config: unknown): config is Required<Pick<LocksConfigPayload, "enabled" | "locks">> & LocksConfigPayload {
  if (!config || typeof config !== "object") return false;

  const candidate = config as LocksConfigPayload;
  if (typeof candidate.enabled !== "boolean" || !Array.isArray(candidate.locks)) {
    return false;
  }

  return candidate.locks.every((lock) => {
    if (!lock || typeof lock !== "object") return false;
    if (lock.scope !== "all" && lock.scope !== "selected") return false;
    if (lock.accessType !== "logged_in" && lock.accessType !== "customer_tag") return false;
    if (lock.customMessage != null && typeof lock.customMessage !== "string") return false;

    if (lock.scope === "selected") {
      if (!Array.isArray(lock.productIds) || lock.productIds.length === 0) return false;
      if (!lock.productIds.every((id) => typeof id === "string" && normalizeId(id) !== "")) return false;
    }

    return lock.accessType !== "customer_tag" || normalizeTag(lock.requiredTag) !== "";
  });
}

export function cartValidationsGenerateRun(
  input: CartValidationsGenerateRunInput
): CartValidationsGenerateRunResult {
  // The Validation object's metafield is authoritative. The shop metafield is
  // deliberately not a fallback: it only serves Liquid storefront rendering
  // and could be stale if a multi-owner update was interrupted.
  const rawConfig = input.validation?.metafield?.value;

  if (!rawConfig) {
    return blockForConfigurationError();
  }

  let config: LocksConfigPayload;
  try {
    config = JSON.parse(rawConfig);
  } catch (error) {
    console.error("Failed to parse Price Gate locks config metafield:", error);
    return blockForConfigurationError();
  }

  if (!isValidConfig(config)) {
    return blockForConfigurationError();
  }

  // A valid, explicitly disabled configuration is the only disabled state.
  if (config.enabled === false || config.locks.length === 0) {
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
  let blockingMessage = "Log in with an approved account to purchase protected products.";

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
          if (lock.customMessage) {
            blockingMessage = lock.customMessage;
          }
          break;
        }
      } else if (lock.accessType === "customer_tag") {
        if (!isAuthenticated) {
          passesAllLocks = false;
          if (lock.customMessage) {
            blockingMessage = lock.customMessage;
          }
          break;
        }
        const requiredTag = normalizeTag(lock.requiredTag);
        if (!requiredTag || !customerTags.has(requiredTag)) {
          passesAllLocks = false;
          if (lock.customMessage) {
            blockingMessage = lock.customMessage;
          }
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
                message: blockingMessage,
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
