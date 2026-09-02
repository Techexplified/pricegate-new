// Price Gate - Storefront Access Control & UX Purchase Protection
(function() {
  // Get shop domain from Shopify Liquid variable, Shopify global object, or hostname
  function getShopDomain() {
    const blockEl = document.querySelector('[data-price-gate-block]');
    return (
      blockEl?.dataset?.shopDomain ||
      window.Shopify?.shop ||
      window.location.hostname
    );
  }
  
  // Customer data is rendered by Liquid because Shopify.customer is not
  // available as a storefront JavaScript API.
  function getCustomerContext() {
    const customerElement = document.getElementById('price-gate-customer');

    if (!customerElement) {
      return { loggedIn: false, tags: [] };
    }

    try {
      const customer = JSON.parse(customerElement.textContent);
      return {
        loggedIn: customer.loggedIn === true,
        tags: Array.isArray(customer.tags) ? customer.tags : [],
      };
    } catch (error) {
      console.warn('Price Gate: Failed to read customer context', error);
      return { loggedIn: false, tags: [] };
    }
  }

  // Get current customer's tags
  function getCustomerTags() {
    return getCustomerContext().tags;
  }

  // Check if customer is logged in
  function isCustomerLoggedIn() {
    return getCustomerContext().loggedIn;
  }
  
  // Fetch active locks from app proxy
  async function fetchLocks() {
    try {
      const shopDomain = getShopDomain();
      const response = await fetch(
        `/apps/locks/get-locks?shop=${encodeURIComponent(shopDomain)}&_t=${Date.now()}`,
        {
          cache: 'no-store',
          headers: {
            'Pragma': 'no-cache',
            'Cache-Control': 'no-cache',
          },
        }
      );
      if (!response.ok) {
        console.warn('Price Gate: Failed to fetch locks', response.status);
        return [];
      }
      const data = await response.json();
      if (data.appEnabled === false) {
        return [];
      }
      return data.locks || [];
    } catch (error) {
      console.error('Price Gate: Failed to fetch locks', error);
      return [];
    }
  }
  
  // Check if customer has access to a lock
  function hasAccessToLock(lock, customerTags, isLoggedIn) {
    if (lock.accessType === 'logged_in') {
      return isLoggedIn;
    }
    
    if (lock.accessType === 'customer_tag') {
      if (!isLoggedIn) return false;
      const requiredTag = lock.accessData?.tag;
      if (!requiredTag) return true; // No tag specified = allow access
      const normalizedRequiredTag = requiredTag.trim().toLowerCase();
      return customerTags.some((tag) =>
        typeof tag === 'string' && tag.trim().toLowerCase() === normalizedRequiredTag
      );
    }
    
    return true; // Default: allow access
  }

  const priceSelector = '[data-price], .price, .product-price';
  const purchaseButtonSelectors = [
    'button[name="add"]',
    'input[name="add"]',
    '[data-add-to-cart]',
    '.add-to-cart',
    '.product-form__submit',
    '.btn-add-to-cart',
    '[data-shopify="payment-button"]',
    '.shopify-payment-button',
    '.shopify-payment-button__button',
    '[data-accelerated-checkout]',
    '.accelerated-checkout-button'
  ].join(', ');

  const formSelectors = [
    'form[action*="/cart/add"]',
    'form[data-type="add-to-cart-form"]',
    '.shopify-product-form',
    '.product-form'
  ].join(', ');

  function getCleanProductId(productId) {
    return String(productId).split('/').pop();
  }

  function getSelectedProductContainers(selectedProductIds) {
    const containers = new Set();

    selectedProductIds.forEach((productId) => {
      const cleanId = getCleanProductId(productId);
      const selectors = [
        `[data-product-id="${cleanId}"]`,
        `[data-product-id="${productId}"]`,
        `.product[data-id="${cleanId}"]`,
        `.product-card[data-id="${cleanId}"]`,
      ];

      document.querySelectorAll(selectors.join(',')).forEach((element) => containers.add(element));
    });

    return containers;
  }

  function getPriceElementsForLock(lock) {
    const priceElements = Array.from(document.querySelectorAll(priceSelector));

    if (lock.scope === 'all') {
      return priceElements;
    }

    if (lock.scope !== 'selected' || !lock.selectedProductIds?.length) {
      return [];
    }

    const selectedIds = new Set(lock.selectedProductIds.map(getCleanProductId));
    const currentProductId = document.querySelector('[data-price-gate-product-id]')?.dataset.priceGateProductId;
    if (currentProductId && selectedIds.has(currentProductId)) {
      return priceElements;
    }

    const selectedContainers = getSelectedProductContainers(lock.selectedProductIds);
    return priceElements.filter((priceElement) =>
      Array.from(selectedContainers).some((container) =>
        container === priceElement || container.contains(priceElement)
      )
    );
  }

  function getPurchaseElementsForLock(lock) {
    if (lock.scope === 'all') {
      return {
        buttons: Array.from(document.querySelectorAll(purchaseButtonSelectors)),
        forms: Array.from(document.querySelectorAll(formSelectors))
      };
    }

    if (lock.scope !== 'selected' || !lock.selectedProductIds?.length) {
      return { buttons: [], forms: [] };
    }

    const selectedIds = new Set(lock.selectedProductIds.map(getCleanProductId));
    const currentProductId = document.querySelector('[data-price-gate-product-id]')?.dataset.priceGateProductId;

    if (currentProductId && selectedIds.has(currentProductId)) {
      return {
        buttons: Array.from(document.querySelectorAll(purchaseButtonSelectors)),
        forms: Array.from(document.querySelectorAll(formSelectors))
      };
    }

    const selectedContainers = getSelectedProductContainers(lock.selectedProductIds);
    const buttons = [];
    const forms = [];

    document.querySelectorAll(purchaseButtonSelectors).forEach((btn) => {
      if (Array.from(selectedContainers).some((c) => c === btn || c.contains(btn))) {
        buttons.push(btn);
      }
    });

    document.querySelectorAll(formSelectors).forEach((form) => {
      if (Array.from(selectedContainers).some((c) => c === form || c.contains(form))) {
        forms.push(form);
      }
    });

    return { buttons, forms };
  }

  // Hide/disable purchase controls and show accessible inline alert
  function applyPurchaseBlocking(lock) {
    const { buttons, forms } = getPurchaseElementsForLock(lock);
    const messageText =
      lock.unauthorizedMessage ||
      'Log in with an approved account to purchase this product.';

    // 1. Hide and disable purchase buttons (Add to cart, Buy now, Dynamic checkout)
    buttons.forEach((btn) => {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.style.display = 'none';
      btn.classList.add('price-gate-purchase-disabled');
    });

    // 2. Hide dynamic checkout wrapper containers
    document.querySelectorAll('[data-shopify="payment-button"], .shopify-payment-button').forEach((el) => {
      if (lock.scope === 'all') {
        el.style.display = 'none';
      } else {
        const selectedContainers = getSelectedProductContainers(lock.selectedProductIds || []);
        if (Array.from(selectedContainers).some((c) => c === el || c.contains(el))) {
          el.style.display = 'none';
        }
      }
    });

    // 3. Progressive enhancement: block form submissions
    forms.forEach((form) => {
      if (!form.dataset.priceGateFormProtected) {
        form.dataset.priceGateFormProtected = 'true';
        form.addEventListener('submit', function(e) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return false;
        }, true);
      }

    });

    // 4. Render one accessible notification for this page, even when a theme
    // exposes separate forms for Add to cart and Buy now.
    if (forms.length > 0 && !document.querySelector('.price-gate-purchase-blocked-message')) {
      const messageEl = document.createElement('div');
      messageEl.className = 'price-gate-purchase-blocked-message';
      messageEl.setAttribute('role', 'alert');
      messageEl.style.cssText = 'padding: 12px 16px; margin: 12px 0; background-color: #f6f6f7; border-left: 4px solid #5c6ac4; color: #202223; font-size: 14px; font-weight: 500; line-height: 1.4; border-radius: 4px;';
      messageEl.textContent = messageText;
      forms[0].appendChild(messageEl);
    }

    return buttons.length > 0 || forms.length > 0;
  }
  
  // Apply price locks
  function applyPriceLock(lock, customerTags, isLoggedIn) {
    const hasAccess = hasAccessToLock(lock, customerTags, isLoggedIn);
    
    if (!hasAccess) {
      const isHidePrice = lock.unauthorizedExperience === 'Hide price';
      const hasPurchaseBlock = applyPurchaseBlocking(lock);

      // Only target the configured product scope
      getPriceElementsForLock(lock).forEach(el => {
        if (isHidePrice || hasPurchaseBlock) {
          el.style.display = 'none';
          el.classList.add('price-gate-hidden');
        } else {
          // Replace price text with message
          el.textContent = lock.unauthorizedMessage || 'Login to view price';
          el.classList.add('price-gate-locked');
          el.style.opacity = '0.6';
        }
      });

    }
  }
  
  // Apply product locks
  function applyProductLock(lock, customerTags, isLoggedIn) {
    const hasAccess = hasAccessToLock(lock, customerTags, isLoggedIn);
    
    if (!hasAccess) {
      if (lock.scope === 'all') {
        // Hide entire product section
        document.querySelectorAll('[data-product], .product, .product-card').forEach(el => {
          el.style.display = 'none';
        });
      } else if (lock.scope === 'selected' && lock.selectedProductIds?.length > 0) {
        // Hide only selected products
        lock.selectedProductIds.forEach(productId => {
          const cleanId = getCleanProductId(productId);
          document.querySelectorAll(`
            [data-product-id="${cleanId}"],
            [data-product-id="${productId}"],
            .product[data-id="${cleanId}"],
            .product-card[data-id="${cleanId}"]
          `).forEach(el => {
            el.style.display = 'none';
          });
        });
      }

      // Apply UX purchase prevention
      applyPurchaseBlocking(lock);
    }
  }
  
  // Hide prices and products based on active locks
  function applyLocks(locks) {
    const customerTags = getCustomerTags();
    const isLoggedIn = isCustomerLoggedIn();
    
    locks.forEach((lock) => {
      if (lock.protectionType === 'price') {
        applyPriceLock(lock, customerTags, isLoggedIn);
      } else if (lock.protectionType === 'product') {
        applyProductLock(lock, customerTags, isLoggedIn);
      }
    });
  }

  // Initialize when DOM is ready
  async function init() {
    const locks = await fetchLocks();
    
    if (!locks || locks.length === 0) {
      // No active locks - show everything normally
      return;
    }
    
    // Apply locks
    applyLocks(locks);
  }
  
  // Run when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
