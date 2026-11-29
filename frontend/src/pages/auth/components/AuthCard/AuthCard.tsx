import { useId, type ReactNode } from 'react'
import styles from './AuthCard.module.scss'

export function AuthCard({
  title,
  subtitle,
  icon,
  children,
}: {
  title: string
  subtitle: string
  icon?: ReactNode
  children: ReactNode
}) {
  const titleId = useId()

  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <header className={styles.header}>
        {icon && (
          <span className={styles.icon} aria-hidden="true">
            {icon}
          </span>
        )}
        <h1 className={styles.title} id={titleId}>
          {title}
        </h1>
        <p className={styles.subtitle}>{subtitle}</p>
      </header>
      {children}
    </section>
  )
}
