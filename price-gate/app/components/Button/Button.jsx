import styles from "./Button.module.css";

export default function Button({
  variant = "primary",
  onClick,
  children,
  icon,
  className = "",
  type = "button",
  ...props
}) {
  const buttonClass = `${styles.button} ${styles[variant]} ${className}`;

  return (
    <button
      type={type}
      className={buttonClass}
      onClick={onClick}
      {...props}
    >
      {icon && <span className={styles.icon}>{icon}</span>}
      <span>{children}</span>
    </button>
  );
}
