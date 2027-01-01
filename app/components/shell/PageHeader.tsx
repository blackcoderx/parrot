import styles from "./Shell.module.css";

/** A page's title, clear of the collapsed sidebar's icon, with its actions on the right. */
export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Buttons for the page. */
  children?: React.ReactNode;
}) {
  return (
    <header className={styles.pageHeader}>
      <div className={styles.pageTitles}>
        <h1 suppressHydrationWarning>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className={styles.pageActions}>{children}</div>}
    </header>
  );
}
