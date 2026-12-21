import { PARTNER_LOGOS } from '@/constants/logos'
import classNames from 'classnames'
import Image from 'next/image'
import styles from './Survey.module.css'

const PartnerLogos = () => (
  <div className={classNames('wrap', 'overflow-hidden', 'justify-center', 'align-center', 'gapped075', 'pb-2', 'mb2')}>
    {PARTNER_LOGOS.map((logo) => (
      <div key={logo.src} className={classNames(styles.logoSlot, 'flex-cc')}>
        <Image
          src={logo.src}
          alt={logo.alt}
          fill
          sizes="(max-width: 768px) 8.75rem, 10.5rem"
          className={styles.logoFit}
        />
      </div>
    ))}
  </div>
)

export default PartnerLogos
