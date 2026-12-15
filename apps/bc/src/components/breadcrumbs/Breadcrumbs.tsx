'use client'
import { useAppEnvironmentStore } from '@/store/AppEnvironment'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight'
import { Box, BoxProps, Link, Breadcrumbs as MUIBreadcrumbs, styled, Typography } from '@mui/material'
import { useMemo } from 'react'
import { useMessageBannerTarget } from './MessageBannerPlacement'

interface Props {
  links: { label: string; link: string }[]
  current: string
}

const StyledContainer = styled(Box)<BoxProps>(({ theme }) => {
  return {
    backgroundColor: theme.palette.primary.light,
    borderRadius: '0 0 1rem 1rem',
    borderColor: theme.palette.divider,
    borderStyle: 'solid',
    borderWidth: '0.125rem',
    gap: '0.5rem',
    padding: '0.5rem 0.75rem',
  }
})

const Breadcrumbs = ({ links, current }: Props) => {
  const { environment } = useAppEnvironmentStore()
  const isCut = useMemo(() => environment === Environment.CUT, [environment])
  const setMessageBannerTarget = useMessageBannerTarget()
  return (
    <>
      <nav role="navigation" aria-label="Breadcrumb" className="main-container">
        <StyledContainer className="flex-cc">
          <MUIBreadcrumbs separator={<KeyboardArrowRightIcon />}>
            {links.map(({ link, label }, index) => (
              <Link key={index} href={link} color={isCut ? 'primary.contrastText' : 'primary'}>
                {label}
              </Link>
            ))}
            <Typography>{current}</Typography>
          </MUIBreadcrumbs>
        </StyledContainer>
      </nav>
      {setMessageBannerTarget && <div ref={setMessageBannerTarget} />}
    </>
  )
}

export default Breadcrumbs
