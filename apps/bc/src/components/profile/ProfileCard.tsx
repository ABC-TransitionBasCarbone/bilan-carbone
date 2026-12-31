import { ReactNode, useId } from 'react'
import styles from './Profile.module.css'

interface Props {
  title: string
  icon: ReactNode
  children?: ReactNode
  action: ReactNode
}

const ProfileCard = ({ title, icon, children, action }: Props) => {
  const titleId = useId()

  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <div className={styles.heading}>
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
      </div>
      <div className={styles.cardContent}>{children}</div>
      <div className={styles.cardAction}>{action}</div>
    </section>
  )
}

export default ProfileCard
