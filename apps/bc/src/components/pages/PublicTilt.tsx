'use client'

import { switchEnvironment } from '@/i18n/environment'
import { getLocale, switchLocale } from '@/i18n/locale'
import PublicContainer from '@abc-transitionbascarbone/common/components/base/PublicContainer'
import Image from '@abc-transitionbascarbone/common/components/document/Image'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { defaultLocale, Locale, LocaleType } from '@abc-transitionbascarbone/common/i18n/config'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import CloseIcon from '@mui/icons-material/Close'
import classNames from 'classnames'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { ReactNode, useEffect, useState } from 'react'
import styles from './Public.module.css'

interface Props {
  children: ReactNode
  question: ReactNode
  environment?: Environment
}
const PublicTiltPage = ({ children, question, environment = Environment.TILT }: Props) => {
  const t = useTranslations()
  const tLocale = useTranslations('locale')
  const tDocumentation = useTranslations('documentationUrlTilt')
  const [locale, setLocale] = useState<LocaleType>(defaultLocale)

  useEffect(() => {
    getLocale().then(setLocale)
    switchEnvironment(environment)
  }, [environment])

  const languages = [{ name: tLocale('fr'), code: 'FR', target: Locale.FR }]

  return (
    <PublicContainer>
      <div className={classNames(styles.info, 'flex-col grow p2 text-center gapped1')}>
        <div>
          <p className="title-h4 mb1">{customRich(t, 'login.welcome')}</p>
        </div>
        <p>
          {customRich(
            t,
            'login.explanation',
            {
              link: (children) => (
                <Link
                  href={tDocumentation('tiltABCPage')}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={styles.info}
                >
                  {children}
                </Link>
              ),
            },
            environment,
          )}
        </p>
        <div className={classNames(styles.partnerLogos, 'w100 p1')}>
          <Image src="/logos/abc/logo_abc.png" width="400" height="195" alt="ABC logo" className={styles.partnerLogo} />
          <CloseIcon />
          <Image
            src="/logos/tilt/logo_tilt.svg"
            width="2511"
            height="857"
            alt="TILT logo"
            className={styles.partnerLogo}
          />
          <CloseIcon />
          <Image
            src="/logos/tilt/udes_blanc.png"
            width="2450"
            height="868"
            alt="UDES logo"
            className={styles.partnerLogo}
          />
        </div>
        <p className={styles.richLinks}>{question}</p>
      </div>
      <div className={classNames(styles.loginForm, 'grow flex-col')}>
        <div className={classNames(styles.header, 'justify-between')}>
          <div className={classNames(styles.locales, 'flex')}>
            {languages.map((language) => (
              <button
                key={language.target}
                title={language.name}
                aria-label={language.name}
                className={classNames(styles.flag, 'flex', {
                  [styles.selected]: language.target === locale,
                })}
                onClick={() => {
                  switchLocale(language.target)
                  setLocale(language.target)
                }}
              >
                <Image alt={language.name} src={`/logos/${language.code}.svg`} width={30} height={20} />
              </button>
            ))}
          </div>
          <Image
            className={classNames(styles.welcomeLogo, 'align-end')}
            src="/logos/logo_BC_noir.png"
            alt="logo"
            width={278}
            height={136}
          />
        </div>
        {children}
      </div>
    </PublicContainer>
  )
}

export default PublicTiltPage
