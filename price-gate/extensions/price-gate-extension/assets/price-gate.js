// Price Gate - Hide prices/products based on locks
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

  // Get current customer's tags.
  function getCustomerTags() {
    return getCustomerContext().tags;
  }

  // Check if customer is logged in.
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
      // Customer must be logged in
      return isLoggedIn;
    }
    
    if (lock.accessType === 'customer_tag') {
      // Customer must have the specific tag
      const requiredTag = lock.accessData?.tag;
      if (!requiredTag) return true; // No tag required = allow access
      const normalizedRequiredTag = requiredTag.trim().toLowerCase();
      return customerTags.some((tag) =>
        typeof tag === 'string' && tag.trim().toLowerCase() === normalizedRequiredTag
      );
    }
    
    return true; // Default: allow access
  }
  
  // Hide prices based on locks
  function applyPriceLocks(locks) {
    const customerTags = getCustomerTags();
    const isLoggedIn = isCustomerLoggedIn();
    
    locks.forEach(lock => {
      if (lock.protectionType === 'price') {
        applyPriceLock(lock, customerTags, isLoggedIn);
      }
    });
  }
  
  // Hide products based on locks
  function applyProductLocks(locks) {
    const customerTags = getCustomerTags();
    const isLoggedIn = isCustomerLoggedIn();
    
    locks.forEach(lock => {
      if (lock.protectionType === 'product') {
        applyProductLock(lock, customerTags, isLoggedIn);
      }
    });
  }

  const priceSelector = '[data-price], .price, .product-price';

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
  
  // Hide prices for a single lock
  function applyPriceLock(lock, customerTags, isLoggedIn) {
    const hasAccess = hasAccessToLock(lock, customerTags, isLoggedIn);
    
    if (!hasAccess) {
      const isHidePrice = lock.unauthorizedExperience === 'Hide price';

      // Only target the configured product scope.
      getPriceElementsForLock(lock).forEach(el => {
        if (isHidePrice) {
          el.style.display = 'none';
          el.classList.add('price-gate-hidden');
        } else {
          // Replace price text with message (default / fallback)
          el.textContent = lock.unauthorizedMessage || 'Login to view price';
          el.classList.add('price-gate-locked');
          el.style.opacity = '0.6';
        }
      });
      
      // Also hide the "Add to cart" button
      document.querySelectorAll('[data-add-to-cart], .add-to-cart, button[name="add"], input[name="add"]').forEach(el => {
        el.style.display = 'none';
      });
    }
  }
  
  // Hide products for a single lock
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
          // Convert Shopify product ID format if needed
          const cleanId = String(productId).split('/').pop(); // Extract just the number
          
          // Try multiple selectors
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
    }
  }
  
  // Initialize when DOM is ready
  async function init() {
    const locks = await fetchLocks();
    
    if (locks.length === 0) {
      // No active locks - show everything
      return;
    }
    
    // Apply locks
    applyPriceLocks(locks);
    applyProductLocks(locks);
  }
  
  // Run when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
