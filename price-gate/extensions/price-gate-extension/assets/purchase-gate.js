/**
 * Price Gate - Storefront Purchase Protection
 * Replaces checkout & buy buttons with custom messages for unauthorized visitors
 * while ensuring product prices ALWAYS stay visible.
 */
(function () {
  "use strict";

  const config = window.PriceGateConfig || {};
  const isLoggedIn = Boolean(config.isLoggedIn);
  const customerTags = (Array.isArray(config.customerTags) ? config.customerTags : [])
    .map((t) => String(t).trim().toLowerCase());
  const loginUrl = config.loginUrl || "/account/login";
  const proxyUrl = config.proxyUrl || "/apps/locks/get-locks";

  let activeLocks = [];
  let isAppEnabled = true;

  const LOCK_SVG = `
    <svg class="pricegate-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
      <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
    </svg>
  `;

  function normalizeId(id) {
    if (!id) return "";
    return String(id).trim().replace(/^gid:\/\/shopify\/Product\//i, "");
  }

  function normalizeTag(tag) {
    if (!tag) return "";
    return String(tag).trim().toLowerCase();
  }

  /**
   * Evaluates if a given product ID is locked for the current visitor
   * @param {string|number} productId
   * @returns {object|null} The matching lock rule if blocked, or null if allowed
   */
  function getBlockingLockForProduct(productId) {
    if (!isAppEnabled || !Array.isArray(activeLocks) || activeLocks.length === 0) {
      return null;
    }

    const cleanProductId = normalizeId(productId);
    if (!cleanProductId) return null;

    for (const lock of activeLocks) {
      let applies = false;
      if (lock.scope === "all") {
        applies = true;
      } else if (lock.scope === "selected" && Array.isArray(lock.productIds)) {
        applies = lock.productIds.some((pId) => normalizeId(pId) === cleanProductId);
      }

      if (!applies) continue;

      // Check authorization
      if (lock.accessType === "logged_in") {
        if (!isLoggedIn) {
          return lock;
        }
      } else if (lock.accessType === "customer_tag") {
        if (!isLoggedIn) {
          return lock;
        }
        const reqTag = normalizeTag(lock.requiredTag);
        if (!reqTag || !customerTags.includes(reqTag)) {
          return lock;
        }
      }
    }

    return null;
  }

  /**
   * Builds the single custom message HTML box
   */
  function createMessageBox(lock) {
    const box = document.createElement("div");
    box.className = "pricegate-locked-box";
    box.setAttribute("data-pricegate-rendered", "true");

    const message =
      lock.customMessage ||
      "Please log in with an authorized account to purchase this product.";

    const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
    const destination = loginUrl.includes("?")
      ? `${loginUrl}&return_to=${returnUrl}`
      : `${loginUrl}?return_to=${returnUrl}`;

    box.innerHTML = `
      <div class="pricegate-message-row">
        ${LOCK_SVG}
        <p class="pricegate-message-text">${escapeHtml(message)}</p>
      </div>
      ${!isLoggedIn ? `<a href="${destination}" class="pricegate-login-btn">Log in to purchase</a>` : ""}
    `;

    return box;
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  /**
   * Robustly resolves the product ID from multiple sources
   */
  function resolveProductId(element) {
    if (config.currentProductId) return String(config.currentProductId);

    // 1. From App Block dataset
    const appBlock = document.querySelector(".pricegate-section-block[data-product-id]");
    if (appBlock && appBlock.dataset.productId) {
      return String(appBlock.dataset.productId);
    }

    // 2. From element or surrounding container
    if (element) {
      const container = element.closest?.("[data-product-id]");
      if (container && container.dataset.productId) return String(container.dataset.productId);
      const prodIdInput = element.querySelector?.('[name="product-id"]');
      if (prodIdInput && prodIdInput.value) return String(prodIdInput.value);
    }

    // 3. From global ShopifyAnalytics or Shopify objects
    if (window.ShopifyAnalytics?.meta?.product?.id) {
      return String(window.ShopifyAnalytics.meta.product.id);
    }
    if (window.__st?.rid) {
      return String(window.__st.rid);
    }

    // 4. From meta tags
    const metaTag = document.querySelector('meta[name="product-id"], meta[property="product:retailer_item_id"]');
    if (metaTag && metaTag.content) {
      return String(metaTag.content);
    }

    return null;
  }

  /**
   * Hides all Add-to-cart and Dynamic Checkout buttons on product page
   */
  function hideProductPurchaseActions(container) {
    const root = container || document;

    // Selector covering all standard Shopify themes (Dawn, Refresh, Impulse, Prestige, etc.)
    const selectorsToHide = [
      ".product-form__buttons",
      ".product-form__submit",
      "button[name='add']",
      "input[name='add']",
      "[data-add-to-cart]",
      ".shopify-payment-button",
      "[data-shopify='payment-button']",
      "shopify-payment-terms",
      ".shopify-payment-button__button",
      ".shopify-payment-button__more-options",
      "form[action*='/cart/add'] button[type='submit']",
      "form[action*='/cart/add'] input[type='submit']",
      ".product-form--sticky button[name='add']",
      ".sticky-cart button",
      ".quick-add__submit",
    ];

    selectorsToHide.forEach((sel) => {
      root.querySelectorAll(sel).forEach((el) => {
        el.classList.add("pricegate-hidden-action");
        el.style.setProperty("display", "none", "important");
        el.setAttribute("aria-hidden", "true");
        if ("disabled" in el) {
          el.disabled = true;
        }
      });
    });
  }

  /**
   * Processes product forms and section blocks on the page
   */
  function processProductForms() {
    const productId = resolveProductId(document);
    if (!productId) return;

    const blockingLock = getBlockingLockForProduct(productId);
    if (!blockingLock) {
      // If allowed, remove any rendered boxes and restore buttons
      document.querySelectorAll("[data-pricegate-rendered='true']").forEach((b) => b.remove());
      return;
    }

    // 1. Hide ALL purchase & checkout actions (Prices stay 100% untouched and visible)
    hideProductPurchaseActions(document);

    // 2. Check if a Price Gate App Block exists on the page
    const sectionBlock = document.querySelector(".pricegate-section-block");

    if (sectionBlock) {
      // Render cleanly inside the App Block
      if (!sectionBlock.querySelector("[data-pricegate-rendered='true']")) {
        sectionBlock.innerHTML = "";
        sectionBlock.appendChild(createMessageBox(blockingLock));
      }
      // Remove any duplicate outside boxes
      document.querySelectorAll("form [data-pricegate-rendered='true']").forEach((b) => b.remove());
    } else {
      // If no App Block was added, insert once in the main button area
      const existingBox = document.querySelector("[data-pricegate-rendered='true']");
      if (!existingBox) {
        const targetContainer =
          document.querySelector(".product-form__buttons")?.parentElement ||
          document.querySelector("product-form") ||
          document.querySelector('form[action*="/cart/add"]') ||
          document.querySelector(".product__info-container") ||
          document.querySelector(".product-form");

        if (targetContainer) {
          targetContainer.appendChild(createMessageBox(blockingLock));
        }
      }
    }

    // 3. Strict Deduplication: ensure only ONE message box exists
    const allBoxes = document.querySelectorAll("[data-pricegate-rendered='true']");
    if (allBoxes.length > 1) {
      for (let i = 1; i < allBoxes.length; i++) {
        allBoxes[i].remove();
      }
    }
  }

  /**
   * Checks cart for locked products and guards checkout buttons
   */
  async function checkCartProtection() {
    try {
      const res = await fetch("/cart.js");
      if (!res.ok) return;
      const cart = await res.json();

      let isCartLocked = false;
      let blockingLockForCart = null;

      for (const item of cart.items || []) {
        const lock = getBlockingLockForProduct(item.product_id);
        if (lock) {
          isCartLocked = true;
          blockingLockForCart = lock;
          break;
        }
      }

      if (isCartLocked && blockingLockForCart) {
        // Disable and hide checkout buttons in cart and cart drawer
        const checkoutBtns = document.querySelectorAll(
          'button[name="checkout"], input[name="checkout"], a[href*="/checkout"], .cart__checkout-button, [name="checkout"], #CartDrawer-Checkout, #checkout'
        );

        checkoutBtns.forEach((btn) => {
          btn.classList.add("pricegate-disabled-action");
          btn.style.setProperty("pointer-events", "none", "important");
          btn.style.setProperty("opacity", "0.5", "important");
          btn.disabled = true;
        });

        // Add cart warning banner if not already present
        const cartContainers = document.querySelectorAll(".cart__footer, .cart-drawer__footer, form[action='/cart'], #CartDrawer");
        cartContainers.forEach((container) => {
          if (!container.querySelector(".pricegate-cart-warning")) {
            const warning = document.createElement("div");
            warning.className = "pricegate-cart-warning";
            warning.innerHTML = `
              ${LOCK_SVG}
              <span>${escapeHtml(blockingLockForCart.customMessage || "One or more items in your cart require authorized login to purchase.")}</span>
            `;
            container.prepend(warning);
          }
        });
      }
    } catch {
      // Ignore cart fetch errors
    }
  }

  /**
   * Intercepts fetch requests to /cart/add to prevent programmatic bypass
   */
  function interceptCartAdd() {
    const originalFetch = window.fetch;
    window.fetch = async function (...args) {
      const url = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
      if (url.includes("/cart/add") && args[1] && args[1].method === "POST") {
        let reqProductId = null;
        try {
          if (args[1].body instanceof FormData) {
            reqProductId = args[1].body.get("product-id") || resolveProductId(document);
          } else if (typeof args[1].body === "string") {
            const parsed = JSON.parse(args[1].body);
            reqProductId = parsed.product_id || resolveProductId(document);
          }
        } catch {
          reqProductId = resolveProductId(document);
        }

        if (reqProductId) {
          const lock = getBlockingLockForProduct(reqProductId);
          if (lock) {
            alert(lock.customMessage || "Please log in with an authorized account to purchase this product.");
            return new Response(JSON.stringify({ error: "Product is locked" }), {
              status: 403,
              headers: { "Content-Type": "application/json" },
            });
          }
        }
      }
      return originalFetch.apply(this, args);
    };
  }

  /**
   * Main Initialization
   */
  async function init() {
    try {
      const response = await fetch(`${proxyUrl}?shop=${encodeURIComponent(window.location.hostname)}`);
      if (response.ok) {
        const data = await response.json();
        isAppEnabled = Boolean(data.enabled);
        activeLocks = Array.isArray(data.locks) ? data.locks : [];
      }
    } catch (e) {
      console.warn("PriceGate: failed to load active locks from app proxy", e);
    }

    if (isAppEnabled && activeLocks.length > 0) {
      processProductForms();
      checkCartProtection();
      interceptCartAdd();

      // Debounced MutationObserver for dynamic theme changes (variant selections, quick views, AJAX carts)
      let debounceTimer = null;
      const observer = new MutationObserver(() => {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          processProductForms();
          checkCartProtection();
        }, 60);
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
