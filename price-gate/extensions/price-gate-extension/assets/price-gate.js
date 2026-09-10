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
    const blockEl = document.querySelector('[data-price-gate-block]');
    const fallbackLoginUrl = blockEl?.dataset?.loginUrl || '/account/login';

    if (!customerElement) {
      return { loggedIn: false, tags: [], loginUrl: fallbackLoginUrl };
    }

    try {
      const customer = JSON.parse(customerElement.textContent);
      return {
        loggedIn: customer.loggedIn === true,
        tags: Array.isArray(customer.tags) ? customer.tags : [],
        loginUrl: customer.loginUrl || fallbackLoginUrl,
      };
    } catch (error) {
      console.warn('Price Gate: Failed to read customer context', error);
      return { loggedIn: false, tags: [], loginUrl: fallbackLoginUrl };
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
    console.log('fetchLocks() called, fetching from /apps/locks/get-locks');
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
      console.log('API response status:', response.status);
      if (!response.ok) {
        console.warn('Price Gate: Failed to fetch locks', response.status);
        return [];
      }
      const data = await response.json();
      console.log('API returned data:', data);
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

  const priceSelector = '.price-item--sale, .price-item_group, [data-price], .price, .product-price';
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
    if (!productId && productId !== 0) return '';
    return String(productId).trim().split('/').pop() || '';
  }

  function isSafeProductContainer(el) {
    if (!el || (el.nodeType !== 1 && !(typeof Element !== 'undefined' && el instanceof Element))) {
      return false;
    }
    const tagName = (el.tagName || '').toUpperCase();
    if (['HTML', 'BODY', 'HEADER', 'NAV', 'FOOTER', 'MAIN'].includes(tagName)) {
      return false;
    }
    // Defensive check: do not treat containers with site header/footer/nav as isolated product containers
    if (typeof el.querySelector === 'function' && el.querySelector('header, nav, footer')) {
      return false;
    }
    return true;
  }

  function renderProductAccessMessage(targetElement, lock) {
    if (document.querySelector('.price-gate-product-access-message')) {
      return;
    }

    const customer = getCustomerContext();
    const messageEl = document.createElement('div');
    messageEl.className = 'price-gate-product-access-message';
    messageEl.setAttribute('role', 'alert');
    messageEl.style.cssText =
      'padding: 16px 20px; margin: 20px 0; background-color: #f6f6f7; border-left: 4px solid #5c6ac4; color: #202223; font-size: 15px; font-weight: 500; line-height: 1.5; border-radius: 4px;';

    const messageText =
      lock?.unauthorizedMessage &&
      lock.unauthorizedMessage !== 'Login to view price' &&
      lock.unauthorizedMessage !== 'Log in with an approved account to purchase this product.'
        ? lock.unauthorizedMessage
        : 'This product is available to approved customers only.';

    const textSpan = document.createElement('span');
    textSpan.textContent = messageText;
    messageEl.appendChild(textSpan);

    if (!customer.loggedIn && customer.loginUrl) {
      const loginLink = document.createElement('a');
      loginLink.href = customer.loginUrl;
      loginLink.textContent = 'Log in';
      loginLink.className = 'price-gate-login-link';
      loginLink.style.cssText =
        'margin-left: 8px; color: #5c6ac4; text-decoration: underline; font-weight: 600;';
      messageEl.appendChild(document.createTextNode(' '));
      messageEl.appendChild(loginLink);
    }

    if (targetElement && targetElement.parentNode) {
      targetElement.parentNode.insertBefore(messageEl, targetElement);
    } else {
      const blockEl = document.querySelector('[data-price-gate-block]');
      if (blockEl) {
        blockEl.appendChild(messageEl);
      } else {
        document.body.prepend(messageEl);
      }
    }
  }

  function hideProductDetailContent(lock) {
    const blockEl = document.querySelector('[data-price-gate-block]');
    const containerSelectors = [
      '.product',
      '.product-section',
      '.product-single',
      '.product-template',
      '.product-template__container',
      '[data-section-type="product"]',
      '.main-product',
      'section.product',
      'section.shopify-section-main-product',
      'section[id*="MainProduct"]',
      'section[id*="main-product"]'
    ];

    let targetContainer = null;

    if (blockEl) {
      targetContainer = blockEl.closest(containerSelectors.join(', '));
    }

    if (!isSafeProductContainer(targetContainer)) {
      for (const selector of containerSelectors) {
        const candidate = document.querySelector(`main ${selector}, ${selector}`);
        if (isSafeProductContainer(candidate)) {
          targetContainer = candidate;
          break;
        }
      }
    }

    if (isSafeProductContainer(targetContainer)) {
      targetContainer.style.display = 'none';
      targetContainer.classList.add('price-gate-hidden');
      renderProductAccessMessage(targetContainer, lock);
      return true;
    }

    // Fallback: hide key product-detail elements only
    const keyElementSelectors = [
      // Product Title
      'h1.product__title, h1.product-title, h1.product-single__title, .product__title, .product-title, .product-single__title, [data-product-title]',
      // Media / Gallery
      '.product__media-wrapper, .product-media-container, .product-gallery, .product-single__photos, .product-single__media, [data-product-media-container], .product-images, .product__gallery, .media-gallery',
      // Product Form
      'form[action*="/cart/add"], form[data-type="add-to-cart-form"], .shopify-product-form, .product-form, .product__form',
      // Product Description
      '.product__description, .product-description, .product-single__description, [data-product-description], .product-details__description',
      // Price area
      '[data-price], .price, .product-price, .product__price, .product-single__price'
    ];

    const elementsToHide = [];
    keyElementSelectors.forEach((selector) => {
      document.querySelectorAll(selector).forEach((el) => {
        if (isSafeProductContainer(el) && !el.closest('header, nav, footer')) {
          elementsToHide.push(el);
        }
      });
    });

    if (elementsToHide.length > 0) {
      elementsToHide.forEach((el) => {
        el.style.display = 'none';
        el.classList.add('price-gate-hidden');
      });
      const firstEl = elementsToHide[0];
      renderProductAccessMessage(firstEl, lock);
      return true;
    }

    console.warn('Price Gate: Could not find reliable product-detail container or elements to hide.');
    return false;
  }

  function getSelectedProductContainers(selectedProductIds) {
    const containers = new Set();

    selectedProductIds.forEach((productId) => {
      const cleanId = getCleanProductId(productId);
      if (!cleanId) return;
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
    console.log('getPriceElementsForLock called'); // ADD THIS
    console.log('priceSelector value:', priceSelector); // ADD THIS
    const priceElements = Array.from(document.querySelectorAll(priceSelector));
    console.log('Elements found by selector:', priceElements.length); // ADD THIS
    console.log('Elements:', priceElements); // ADD THIS

    if (lock.scope === 'all') {
      return priceElements;
    }

    if (lock.scope !== 'selected' || !lock.selectedProductIds?.length) {
      return [];
    }

    const selectedIds = new Set(lock.selectedProductIds.map(getCleanProductId).filter(Boolean));
    const currentProductEl = document.querySelector('[data-price-gate-product-id]');
    const currentProductId = currentProductEl?.dataset?.priceGateProductId;
    const cleanCurrentId = getCleanProductId(currentProductId);
    if (cleanCurrentId && selectedIds.has(cleanCurrentId)) {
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

    const selectedIds = new Set(lock.selectedProductIds.map(getCleanProductId).filter(Boolean));
    const currentProductEl = document.querySelector('[data-price-gate-product-id]');
    const currentProductId = currentProductEl?.dataset?.priceGateProductId;
    const cleanCurrentId = getCleanProductId(currentProductId);

    if (cleanCurrentId && selectedIds.has(cleanCurrentId)) {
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
    // Do not create a duplicate message if a product-access message is already rendered.
    if (
      forms.length > 0 &&
      !document.querySelector('.price-gate-purchase-blocked-message') &&
      !document.querySelector('.price-gate-product-access-message')
    ) {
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
  // function applyPriceLock(lock, customerTags, isLoggedIn) {
  //   const hasAccess = hasAccessToLock(lock, customerTags, isLoggedIn);
  //   console.log('applyPriceLock: hasAccess =', hasAccess);
    
  //   if (!hasAccess) {
  //     console.log('No access, hiding prices');
  //     const isHidePrice = lock.unauthorizedExperience === 'Hide price';
  //     const hasPurchaseBlock = applyPurchaseBlocking(lock);

  //     // Only target the configured product scope
  //     getPriceElementsForLock(lock).forEach(el => {
  //       if (isHidePrice || hasPurchaseBlock) {
  //         el.style.display = 'none';
  //         el.classList.add('price-gate-hidden');
  //       } else {
  //         // Replace price text with message
  //         el.textContent = lock.unauthorizedMessage || 'Login to view price';
  //         el.classList.add('price-gate-locked');
  //         el.style.opacity = '0.6';
  //       }
  //     });

  //   }
  // }

  function applyPriceLock(lock, customerTags, isLoggedIn) {
  const hasAccess = hasAccessToLock(lock, customerTags, isLoggedIn);
  console.log('applyPriceLock: hasAccess =', hasAccess);
  
  if (!hasAccess) {
    console.log('No access, hiding prices');
    const isHidePrice = lock.unauthorizedExperience === 'Hide price';
    const hasPurchaseBlock = applyPurchaseBlocking(lock);
    
    const priceElements = getPriceElementsForLock(lock); // ADD THIS
    console.log('Found price elements:', priceElements.length); // ADD THIS
    console.log('Price elements:', priceElements); // ADD THIS

    priceElements.forEach((el, idx) => {
      console.log(`Processing element ${idx}:`, el); // ADD THIS
      
      if (isHidePrice || hasPurchaseBlock) {
        el.style.display = 'none';
        el.classList.add('price-gate-hidden');
      } else {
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
        const selectedIds = new Set(lock.selectedProductIds.map(getCleanProductId).filter(Boolean));
        const currentProductEl = document.querySelector('[data-price-gate-product-id]');
        const currentProductId = currentProductEl?.dataset?.priceGateProductId;
        const cleanCurrentId = getCleanProductId(currentProductId);

        // If on the product detail page for a selected locked product, hide product detail content
        if (cleanCurrentId && selectedIds.has(cleanCurrentId)) {
          hideProductDetailContent(lock);
        }

        // Hide only selected products on collection / search / card listings
        lock.selectedProductIds.forEach(productId => {
          const cleanId = getCleanProductId(productId);
          if (!cleanId) return;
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
      console.log('No locks returned, showing everything');
      return;
    }
    
    // Apply locks
    console.log('Applying locksee...');
    applyLocks(locks);
  }
  
  // Run when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
