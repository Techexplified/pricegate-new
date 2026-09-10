const VALID_SCOPES = new Set(["all", "selected"]);
const VALID_ACCESS_TYPES = new Set(["logged_in", "customer_tag"]);
const VALID_STATUSES = new Set(["active", "draft", "inactive"]);

/** Validate untrusted admin form data before it becomes checkout policy. */
export function validateLockInput({ scope, accessType, status, selectedProductIds, requiredTag }) {
  if (!VALID_SCOPES.has(scope)) return "Invalid lock scope.";
  if (!VALID_ACCESS_TYPES.has(accessType)) return "Invalid checkout access rule.";
  if (status !== undefined && !VALID_STATUSES.has(status)) return "Invalid lock status.";

  if (scope === "selected") {
    if (!Array.isArray(selectedProductIds) || selectedProductIds.length === 0) {
      return "Select at least one product for a selected-products lock.";
    }
    if (!selectedProductIds.every((id) => typeof id === "string" && id.trim() !== "")) {
      return "Invalid protected product.";
    }
  }

  if (accessType === "customer_tag" && (!requiredTag || !String(requiredTag).trim())) {
    return "A customer tag is required for this access rule.";
  }

  return null;
}
