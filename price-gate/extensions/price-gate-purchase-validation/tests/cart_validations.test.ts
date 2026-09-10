import { describe, it, expect } from "vitest";
import {
  cartValidationsGenerateRun,
  type CartValidationsGenerateRunInput,
} from "../src/cart_validations_generate_run";

describe("Price Gate Cart & Checkout Validation Function", () => {
  const sampleProduct1 = "gid://shopify/Product/111";
  const sampleProduct2 = "gid://shopify/Product/222";

  const createInput = (options: {
    isAuthenticated?: boolean;
    hasTags?: Array<{ tag: string; hasTag: boolean }>;
    lines?: Array<{ productId: string; quantity?: number }>;
    config?: unknown;
  }): CartValidationsGenerateRunInput => {
    return {
      cart: {
        buyerIdentity: options.isAuthenticated
          ? {
              isAuthenticated: true,
              customer: {
                id: "gid://shopify/Customer/999",
                hasTags: options.hasTags || [],
              },
            }
          : {
              isAuthenticated: false,
              customer: null,
            },
        lines: (options.lines || [{ productId: sampleProduct1 }]).map((l) => ({
          quantity: l.quantity || 1,
          merchandise: {
            __typename: "ProductVariant",
            id: "gid://shopify/ProductVariant/888",
            product: {
              id: l.productId,
            },
          },
        })),
      },
      validation: {
        metafield: options.config
          ? { value: typeof options.config === "string" ? options.config : JSON.stringify(options.config) }
          : null,
      },
    };
  };

  it("blocks a guest buyer when an active logged_in lock protects all products", () => {
    const input = createInput({
      isAuthenticated: false,
      config: {
        enabled: true,
        locks: [
          {
            id: "lock-1",
            scope: "all",
            accessType: "logged_in",
          },
        ],
      },
    });

    const result = cartValidationsGenerateRun(input);
    expect(result.operations).toHaveLength(1);
    expect(result.operations[0].validationAdd.errors).toEqual([
      {
        message: "Log in with an approved account to purchase protected products.",
        target: "$.cart",
      },
    ]);
  });

  it("allows a logged-in buyer when an active logged_in lock is in place", () => {
    const input = createInput({
      isAuthenticated: true,
      config: {
        enabled: true,
        locks: [
          {
            id: "lock-1",
            scope: "all",
            accessType: "logged_in",
          },
        ],
      },
    });

    const result = cartValidationsGenerateRun(input);
    expect(result.operations).toHaveLength(0);
  });

  it("blocks a guest buyer when an active customer_tag lock is in place", () => {
    const input = createInput({
      isAuthenticated: false,
      config: {
        enabled: true,
        locks: [
          {
            id: "lock-2",
            scope: "all",
            accessType: "customer_tag",
            requiredTag: "wholesale",
          },
        ],
      },
    });

    const result = cartValidationsGenerateRun(input);
    expect(result.operations).toHaveLength(1);
    expect(result.operations[0].validationAdd.errors[0].target).toBe("$.cart");
  });

  it("blocks a logged-in buyer lacking the required customer tag", () => {
    const input = createInput({
      isAuthenticated: true,
      hasTags: [{ tag: "retail", hasTag: true }, { tag: "wholesale", hasTag: false }],
      config: {
        enabled: true,
        locks: [
          {
            id: "lock-2",
            scope: "all",
            accessType: "customer_tag",
            requiredTag: "wholesale",
          },
        ],
      },
    });

    const result = cartValidationsGenerateRun(input);
    expect(result.operations).toHaveLength(1);
    expect(result.operations[0].validationAdd.errors[0].message).toContain("approved account");
  });

  it("allows a logged-in buyer with the required customer tag (case-insensitive & trimmed)", () => {
    const input = createInput({
      isAuthenticated: true,
      hasTags: [{ tag: "  WHOLESALE  ", hasTag: true }],
      config: {
        enabled: true,
        locks: [
          {
            id: "lock-2",
            scope: "all",
            accessType: "customer_tag",
            requiredTag: "wholesale",
          },
        ],
      },
    });

    const result = cartValidationsGenerateRun(input);
    expect(result.operations).toHaveLength(0);
  });

  it("blocks only selected products and allows non-protected products", () => {
    // Guest buying non-protected product2 -> Allowed
    const allowedInput = createInput({
      isAuthenticated: false,
      lines: [{ productId: sampleProduct2 }],
      config: {
        enabled: true,
        locks: [
          {
            id: "lock-3",
            scope: "selected",
            accessType: "logged_in",
            productIds: [sampleProduct1],
          },
        ],
      },
    });
    expect(cartValidationsGenerateRun(allowedInput).operations).toHaveLength(0);

    // Guest buying protected product1 -> Blocked
    const blockedInput = createInput({
      isAuthenticated: false,
      lines: [{ productId: sampleProduct1 }],
      config: {
        enabled: true,
        locks: [
          {
            id: "lock-3",
            scope: "selected",
            accessType: "logged_in",
            productIds: [sampleProduct1],
          },
        ],
      },
    });
    expect(cartValidationsGenerateRun(blockedInput).operations).toHaveLength(1);
  });

  it("blocks every product when scope is all", () => {
    const input = createInput({
      isAuthenticated: false,
      lines: [{ productId: sampleProduct2 }],
      config: {
        enabled: true,
        locks: [
          {
            id: "lock-4",
            scope: "all",
            accessType: "logged_in",
          },
        ],
      },
    });

    const result = cartValidationsGenerateRun(input);
    expect(result.operations).toHaveLength(1);
  });

  it("handles multi-lock conflicts by requiring buyer to satisfy every applicable lock", () => {
    // Lock A requires logged in, Lock B requires tag "vip"
    const config = {
      enabled: true,
      locks: [
        {
          id: "lock-a",
          scope: "all",
          accessType: "logged_in",
        },
        {
          id: "lock-b",
          scope: "all",
          accessType: "customer_tag",
          requiredTag: "vip",
        },
      ],
    };

    // Buyer is logged in but has wrong tag -> Blocked
    const buyerWithoutVip = createInput({
      isAuthenticated: true,
      hasTags: [{ tag: "wholesale", hasTag: true }],
      config,
    });
    expect(cartValidationsGenerateRun(buyerWithoutVip).operations).toHaveLength(1);

    // Buyer is logged in and has "vip" tag -> Allowed
    const buyerWithVip = createInput({
      isAuthenticated: true,
      hasTags: [{ tag: "vip", hasTag: true }],
      config,
    });
    expect(cartValidationsGenerateRun(buyerWithVip).operations).toHaveLength(0);
  });

  it("allows all purchases when app is disabled in configuration", () => {
    const input = createInput({
      isAuthenticated: false,
      config: {
        enabled: false,
        locks: [
          {
            id: "lock-1",
            scope: "all",
            accessType: "logged_in",
          },
        ],
      },
    });

    const result = cartValidationsGenerateRun(input);
    expect(result.operations).toHaveLength(0);
  });

  it("fails closed when configuration is missing or malformed", () => {
    const missingConfigInput = createInput({
      isAuthenticated: false,
      config: null,
    });
    expect(cartValidationsGenerateRun(missingConfigInput).operations).toHaveLength(1);

    const malformedConfigInput = createInput({
      isAuthenticated: false,
      config: "invalid-json",
    });
    expect(cartValidationsGenerateRun(malformedConfigInput).operations).toHaveLength(1);
  });

  it("does not use the storefront shop metafield as an enforcement fallback", () => {
    const input = createInput({
      isAuthenticated: true,
      config: null,
    });
    input.shop = {
      metafield: {
        value: JSON.stringify({ enabled: false, locks: [] }),
      },
    };
    expect(cartValidationsGenerateRun(input).operations).toHaveLength(1);
  });

  it("fails closed for an unknown or incomplete lock rule", () => {
    const unknownAccessType = createInput({
      isAuthenticated: true,
      config: {
        enabled: true,
        locks: [{ id: "lock-unknown", scope: "all", accessType: "everyone" }],
      },
    });
    expect(cartValidationsGenerateRun(unknownAccessType).operations).toHaveLength(1);

    const selectedWithoutProducts = createInput({
      isAuthenticated: true,
      config: {
        enabled: true,
        locks: [{ id: "lock-empty", scope: "selected", accessType: "logged_in", productIds: [] }],
      },
    });
    expect(cartValidationsGenerateRun(selectedWithoutProducts).operations).toHaveLength(1);
  });

  it("returns the merchant configured custom message in the validation error", () => {
    const input = createInput({
      isAuthenticated: false,
      config: {
        enabled: true,
        locks: [
          {
            id: "lock-wholesale",
            scope: "all",
            accessType: "customer_tag",
            requiredTag: "wholesale",
            customMessage: "Wholesale members only. Please log in to complete your purchase.",
          },
        ],
      },
    });

    const result = cartValidationsGenerateRun(input);
    expect(result.operations).toHaveLength(1);
    expect(result.operations[0].validationAdd.errors).toEqual([
      {
        message: "Wholesale members only. Please log in to complete your purchase.",
        target: "$.cart",
      },
    ]);
  });
});
