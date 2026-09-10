import styles from "./InfoBanner.module.css";

const ExternalLinkIcon = () => (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={styles.externalIcon}
  >
    <line x1="7" y1="17" x2="17" y2="7" />
    <polyline points="7 7 17 7 17 17" />
  </svg>
);

export default function InfoBanner({
  message,
  title,
  children,
  linkText,
  linkHref,
  linkExternal = true,
}) {
  const defaultMessage = "This lock will block unauthorized checkout for all products in your store and new products added in the future.";
  const hasContent = message || children;

  return (
    <div className={styles.banner}>
      <div className={styles.iconContainer}>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={styles.icon}
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
      </div>
      <div className={styles.textContainer}>
        {title && <h4 className={styles.title}>{title}</h4>}
        {hasContent && (
          <div className={styles.text}>
            {children || message || defaultMessage}
          </div>
        )}
        {linkText && linkHref && (
          <div className={styles.linkWrapper}>
            <a
              href={linkHref}
              target={linkExternal ? "_blank" : undefined}
              rel={linkExternal ? "noopener noreferrer" : undefined}
              className={styles.link}
            >
              {linkText}
              {linkExternal && <ExternalLinkIcon />}
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
