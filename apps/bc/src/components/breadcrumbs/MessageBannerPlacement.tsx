'use client'

import { Box } from '@mui/material'
import { useLayoutEffect, useRef } from 'react'

interface Props {
  banners: React.ReactNode
  children: React.ReactNode
  className: string
}

const MessageBannerPlacement = ({ banners, children, className }: Props) => {
  const bannerRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const banner = bannerRef.current
    const container = banner?.parentElement
    if (!banner || !container) {
      return
    }

    const updateHeight = () => {
      container.style.setProperty('--message-banner-height', `${banner.offsetHeight}px`)
    }
    updateHeight()
    const observer = new ResizeObserver(updateHeight)
    observer.observe(banner)

    return () => {
      observer.disconnect()
      container.style.removeProperty('--message-banner-height')
    }
  }, [])

  return (
    <Box component="main" className={className}>
      <div ref={bannerRef}>{banners}</div>
      {children}
    </Box>
  )
}

export default MessageBannerPlacement
