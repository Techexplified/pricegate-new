import { useState, useEffect, useRef } from "react";
import StatusBadge from "../StatusBadge/StatusBadge";
import styles from "./ProductSelectionModal.module.css";

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const CloseIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const FilterIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
  </svg>
);

const EmptyImageIcon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#babfc3" strokeWidth="1.5">
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <polyline points="21 15 16 10 5 21" />
  </svg>
);

export default function ProductSelectionModal({
  isOpen,
  onClose,
  onSelectProducts,
  products = [],
  totalCount = 0,
  pageInfo = {},
  onLoadMore,
  isLoading = false,
  shopName = "Store",
  initialSelectedIds = [],
  currentPage = 1,
  onSearch,
}) {
  const [selectedIds, setSelectedIds] = useState(new Set(initialSelectedIds));
  const [searchVal, setSearchVal] = useState("");
  const hasOpenedSearch = useRef(false);
  const onSearchRef = useRef(onSearch);

  useEffect(() => {
    onSearchRef.current = onSearch;
  }, [onSearch]);

  // Sync initial selection when modal opens
  useEffect(() => {
    if (isOpen) {
      setSelectedIds(new Set(initialSelectedIds));
    }
  }, [isOpen, initialSelectedIds]);

  // Debounce only searches that follow a user edit. Opening the picker should
  // display the products already loaded by the route without another request.
  useEffect(() => {
    if (!isOpen) {
      hasOpenedSearch.current = false;
      return undefined;
    }

    if (!hasOpenedSearch.current) {
      hasOpenedSearch.current = true;
      return undefined;
    }

    const delayDebounce = setTimeout(() => {
      onSearchRef.current(searchVal);
    }, 450);

    return () => clearTimeout(delayDebounce);
  }, [searchVal, isOpen]);

  if (!isOpen) return null;

  const handleToggleSelectProduct = (productId) => {
    const next = new Set(selectedIds);
    if (next.has(productId)) {
      next.delete(productId);
    } else {
      next.add(productId);
    }
    setSelectedIds(next);
  };

  const handleToggleSelectAllCurrentPage = () => {
    const next = new Set(selectedIds);
    const currentPageProductIds = products.map((p) => p.id);
    const allCurrentSelected = currentPageProductIds.every((id) => next.has(id));

    if (allCurrentSelected) {
      // Uncheck all on current page
      currentPageProductIds.forEach((id) => next.delete(id));
    } else {
      // Check all on current page
      currentPageProductIds.forEach((id) => next.add(id));
    }
    setSelectedIds(next);
  };

  const handleClearAll = (e) => {
    e.preventDefault();
    setSelectedIds(new Set());
  };

  const handleSelectProductsSubmit = () => {
    onSelectProducts(Array.from(selectedIds));
  };

  // Helper to determine if all items on current page are selected
  const allCurrentSelected = products.length > 0 && products.every((p) => selectedIds.has(p.id));

  // Determine pagination showing indices
  const itemsPerPage = 25;
  const showFrom = totalCount === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  const showTo = Math.min(currentPage * itemsPerPage, totalCount);

  // Generate page numbers
  const totalPages = Math.ceil(totalCount / itemsPerPage);
  const pageNumbers = [];
  for (let i = 1; i <= Math.min(totalPages, 5); i++) {
    pageNumbers.push(i);
  }

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modalCard}>
        {/* Header */}
        <header className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>Select products</h2>
          <button type="button" className={styles.closeButton} onClick={onClose} aria-label="Close modal">
            <CloseIcon />
          </button>
        </header>

        {/* Search & Filter Row */}
        <section className={styles.searchRow}>
          <div className={styles.searchContainer}>
            <span className={styles.searchIcon}>
              <SearchIcon />
            </span>
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Search products"
              value={searchVal}
              onChange={(e) => setSearchVal(e.target.value)}
            />
          </div>
          <button type="button" className={styles.filterButton}>
            <FilterIcon />
            <span>Add filter</span>
          </button>
        </section>

        {/* Selected Status Strip */}
        <section className={styles.statusStrip}>
          <span className={styles.selectedCount}>
            {selectedIds.size} products selected
          </span>
          {selectedIds.size > 0 && (
            <a href="#clear" onClick={handleClearAll} className={styles.clearLink}>
              Clear all
            </a>
          )}
        </section>

        {/* Table Area */}
        <div className={styles.tableWrapper}>
          {products.length === 0 ? (
            isLoading ? (
            <div className={styles.loadingState}>
              <div className={styles.spinner}></div>
              <p>Loading products...</p>
            </div>
            ) : (
            <div className={styles.emptyState}>
              <p>No products found.</p>
            </div>
            )
          ) : (
            <>
              {isLoading && (
                <div className={styles.loadingInline} role="status">
                  <div className={styles.spinner}></div>
                  <span>Loading products...</span>
                </div>
              )}
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.checkboxCol}>
                    <input
                      type="checkbox"
                      className={styles.checkbox}
                      checked={allCurrentSelected}
                      onChange={handleToggleSelectAllCurrentPage}
                    />
                  </th>
                  <th>Product</th>
                  <th>Status</th>
                  <th>Type</th>
                  <th>Vendor</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const isChecked = selectedIds.has(product.id);
                  const imageUrl = product.imageUrl;
                  const imageAlt = product.imageAlt || product.title;

                  return (
                    <tr key={product.id} className={isChecked ? styles.selectedRow : ""}>
                      <td className={styles.checkboxCol}>
                        <input
                          type="checkbox"
                          className={styles.checkbox}
                          checked={isChecked}
                          onChange={() => handleToggleSelectProduct(product.id)}
                        />
                      </td>
                      <td className={styles.productCol}>
                        <div className={styles.thumbnailWrapper}>
                          {imageUrl ? (
                            <img src={imageUrl} alt={imageAlt} className={styles.thumbnail} />
                          ) : (
                            <EmptyImageIcon />
                          )}
                        </div>
                        <a href="#product" className={styles.productLink} onClick={(e) => e.preventDefault()}>
                          {product.title}
                        </a>
                      </td>
                      <td>
                        <StatusBadge status={product.status} />
                      </td>
                      <td>{product.productType || "—"}</td>
                      <td>{shopName}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </>
          )}
        </div>

        {/* Pagination Section */}
        <footer className={styles.paginationRow}>
          <div className={styles.paginationInfo}>
            Showing {showFrom} to {showTo} of {totalCount} products
          </div>
          <div className={styles.paginationControls}>
            <button
              type="button"
              className={styles.pageArrow}
              disabled={!pageInfo.hasPreviousPage || isLoading}
              onClick={() => onLoadMore(pageInfo.startCursor, "prev", currentPage - 1)}
              aria-label="Previous page"
            >
              &lt;
            </button>
            {pageNumbers.map((num) => (
              <button
                key={num}
                type="button"
                className={`${styles.pageNumber} ${currentPage === num ? styles.activePage : ""}`}
                disabled={isLoading}
                onClick={() => {
                  if (num !== currentPage) {
                    onLoadMore(null, "goto", num);
                  }
                }}
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              className={styles.pageArrow}
              disabled={!pageInfo.hasNextPage || isLoading}
              onClick={() => onLoadMore(pageInfo.endCursor, "next", currentPage + 1)}
              aria-label="Next page"
            >
              &gt;
            </button>
          </div>
        </footer>

        {/* Modal Action Footer */}
        <footer className={styles.modalFooter}>
          <button type="button" className={styles.cancelBtn} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={styles.selectBtn} onClick={handleSelectProductsSubmit}>
            Select products
          </button>
        </footer>
      </div>
    </div>
  );
}
