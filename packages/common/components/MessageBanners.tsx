'use client'

import { MessageBannerSeverity } from '@abc-transitionbascarbone/common/db/enums'
import type { AlertProps } from '@mui/material/Alert'
import Alert from '@mui/material/Alert'
import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { useCallback, useEffect, useState } from 'react'
import {
  getMessageBannerDismissalTimeRemaining,
  getMessageBannerExpirationDelay,
  MESSAGE_BANNER_DISMISSAL_STORAGE_PREFIX,
  readMessageBannerDismissal,
  startMessageBannerRefresh,
  writeMessageBannerDismissal,
} from '../utils/messageBanner'
import styles from './MessageBanners.module.css'

const severityToAlertColor: Record<MessageBannerSeverity, NonNullable<AlertProps['severity']>> = {
  [MessageBannerSeverity.INFO]: 'info',
  [MessageBannerSeverity.SUCCESS]: 'success',
  [MessageBannerSeverity.WARNING]: 'warning',
  [MessageBannerSeverity.ERROR]: 'error',
}

interface MessageBanner {
  id: string
  message: string
  severity: MessageBannerSeverity
  endDate: Date
}

interface MessageBannerItemProps extends MessageBanner {
  onVisibilityChange: (id: string, visible: boolean) => void
}

const MessageBannerItem = ({ id, message, severity, endDate, onVisibilityChange }: MessageBannerItemProps) => {
  const storageKey = `${MESSAGE_BANNER_DISMISSAL_STORAGE_PREFIX}${id}`
  const [dismissedAt, setDismissedAt] = useState<number | null>(null)
  const [dismissalLoaded, setDismissalLoaded] = useState(false)
  const [now, setNow] = useState(Date.now)
  const expiresAt = endDate.getTime()

  useEffect(() => {
    setDismissedAt(readMessageBannerDismissal(storageKey))
    setDismissalLoaded(true)
  }, [storageKey])

  useEffect(() => {
    const delay = getMessageBannerExpirationDelay(expiresAt)
    if (delay === null) {
      if (now <= expiresAt) {
        setNow(Date.now())
      }
      return
    }
    const timeout = window.setTimeout(() => setNow(Date.now()), delay)
    return () => window.clearTimeout(timeout)
  }, [expiresAt, now])

  useEffect(() => {
    if (dismissedAt === null) {
      return
    }

    const remaining = getMessageBannerDismissalTimeRemaining(dismissedAt)
    if (remaining <= 0) {
      writeMessageBannerDismissal(storageKey, null)
      setDismissedAt(null)
      return
    }

    const timeout = window.setTimeout(() => {
      writeMessageBannerDismissal(storageKey, null)
      setDismissedAt(null)
    }, remaining)

    return () => window.clearTimeout(timeout)
  }, [dismissedAt, storageKey])

  useEffect(() => {
    const visible =
      dismissalLoaded &&
      now <= expiresAt &&
      (dismissedAt === null || getMessageBannerDismissalTimeRemaining(dismissedAt) <= 0)
    onVisibilityChange(id, visible)
  }, [dismissalLoaded, dismissedAt, expiresAt, id, now, onVisibilityChange])

  const dismiss = () => {
    const now = Date.now()
    setDismissedAt(now)
    writeMessageBannerDismissal(storageKey, now)
  }

  if (
    !dismissalLoaded ||
    now > expiresAt ||
    (dismissedAt !== null && getMessageBannerDismissalTimeRemaining(dismissedAt) > 0)
  ) {
    return null
  }

  return (
    <Alert severity={severityToAlertColor[severity]} variant="filled" onClose={dismiss} className={styles.banner}>
      <span className={styles.message}>{message}</span>
    </Alert>
  )
}

interface Props {
  banners: MessageBanner[]
  fallback?: ReactNode
}

const MessageBanners = ({ banners, fallback }: Props) => {
  const router = useRouter()

  useEffect(() => startMessageBannerRefresh(router.refresh), [router])

  const nonEmptyBanners = banners.filter((banner) => banner.message.trim().length > 0)
  const [visibleBannerIds, setVisibleBannerIds] = useState<Set<string>>(
    () => new Set(nonEmptyBanners.map((banner) => banner.id)),
  )

  useEffect(() => {
    setVisibleBannerIds(
      (currentIds) => new Set([...currentIds].filter((id) => nonEmptyBanners.some((banner) => banner.id === id))),
    )
  }, [banners])

  const handleVisibilityChange = useCallback((id: string, visible: boolean) => {
    setVisibleBannerIds((currentIds) => {
      if (visible === currentIds.has(id)) {
        return currentIds
      }

      const nextIds = new Set(currentIds)
      if (visible) {
        nextIds.add(id)
      } else {
        nextIds.delete(id)
      }
      return nextIds
    })
  }, [])

  const hasVisibleBanner = visibleBannerIds.size > 0

  return (
    <div className={`flex-col gapped1 p1 ${styles.banners}`}>
      {nonEmptyBanners.map((banner) => (
        <MessageBannerItem key={banner.id} {...banner} onVisibilityChange={handleVisibilityChange} />
      ))}
      {!hasVisibleBanner && fallback}
    </div>
  )
}

export default MessageBanners
