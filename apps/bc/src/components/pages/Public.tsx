'use client'
import { switchEnvironment } from '@/i18n/environment'
import { getLocale, switchLocale } from '@/i18n/locale'
import PublicContainer from '@abc-transitionbascarbone/common/components/base/PublicContainer'
import Image from '@abc-transitionbascarbone/common/components/document/Image'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { defaultLocale, Locale, LocaleType } from '@abc-transitionbascarbone/common/i18n/config'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import classNames from 'classnames'
import { useTranslations } from 'next-intl'
import { ReactNode, useEffect, useState } from 'react'
import styles from './Public.module.css'

interface Props {
  question: ReactNode
  children: ReactNode
  environment?: Environment
}

const PublicPage = ({ question, children, environment = Environment.BC }: Props) => {
  const t = useTranslations('login')
  const tLinks = useTranslations('links')
  const tLocale = useTranslations('locale')
  const [locale, setLocale] = useState<LocaleType>(defaultLocale)

  useEffect(() => {
    getLocale().then(setLocale)
    switchEnvironment(environment)
  }, [])

  const languages = [
    { name: tLocale('en'), code: 'GB', target: Locale.EN },
    { name: tLocale('fr'), code: 'FR', target: Locale.FR },
  ]

  return (
    <PublicContainer>
      <div className={classNames(styles.info, 'grow p2 text-center')}>
        <p className="title-h4 mb1">{customRich(t, 'welcome')}</p>
        <p className={styles.richLinks}>
          {customRich(t, 'explanation', { env: environment, linkTranslations: tLinks })}
        </p>
        <Image
          src="/logos/monogramme_BC_noir.png"
          alt="logo"
          width={400}
          height={400}
          className={classNames(styles.image, 'w100')}
        />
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

export default PublicPage
