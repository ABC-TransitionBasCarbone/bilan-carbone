import { Locale } from '@abc-transitionbascarbone/common/i18n/config'
import { isObject, mergeObjects } from '@abc-transitionbascarbone/common/utils/object'
import { getRequestConfig } from 'next-intl/server'
import { getLocale } from './locale'

export default getRequestConfig(async () => {
  const locale = await getLocale()

  const commonMessages = await import(`../../../../packages/common/i18n/translations/${locale}/common.json`)
    .then((m) => m.default)
    .catch(() =>
      import(`../../../../packages/common/i18n/translations/${Locale.FR}/common.json`).then((m) => m.default),
    )

  const mipMessages = await import(`./translations/${locale}/mip.json`)
    .then((m) => m.default)
    .catch(() => import(`./translations/${Locale.FR}/mip.json`).then((m) => m.default))

  return {
    locale,
    messages: mergeObjects(
      {},
      isObject(commonMessages) ? commonMessages : {},
      { carbonResultUnits: commonMessages.study.results.units },
      isObject(mipMessages) ? mipMessages : {},
    ),
  }
})
