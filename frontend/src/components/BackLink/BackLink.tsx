import { ArrowLeft } from 'lucide-react'
import {
  createPath,
  Link,
  useOutletContext,
  useResolvedPath,
  type LinkProps,
} from 'react-router-dom'
import type { AppLayoutContext } from '@/layouts/AppLayout/AppLayout'
import styles from './BackLink.module.scss'

type BackLinkProps = Pick<LinkProps, 'to' | 'children' | 'onClick'> & {
  showWhenInSidebar?: boolean
}

export function BackLink({ to, children, onClick, showWhenInSidebar }: BackLinkProps) {
  const context = useOutletContext<AppLayoutContext | null>()
  const path = createPath(useResolvedPath(to))
  // Voltas que também fecham um formulário ou detalhe devem executar a ação local.
  if (!showWhenInSidebar && !onClick && context?.sidebarPaths?.includes(path)) return null

  return (
    <Link to={to} onClick={onClick} className={styles.link}>
      <ArrowLeft size={16} aria-hidden="true" />
      {children}
    </Link>
  )
}
