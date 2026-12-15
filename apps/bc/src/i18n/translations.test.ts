import { Locale } from '@abc-transitionbascarbone/common/i18n/config'
import { mergeObjects } from '@abc-transitionbascarbone/common/utils/object'
import { expect } from '@jest/globals'
import fs from 'fs'
import path from 'path'

type Translation = { [k: string]: string | Translation }

interface TranslationObj {
  name: string
  fr: Translation
  en?: Translation
  es?: Translation
  it?: Translation
  ro?: Translation
  hr?: Translation
  hu?: Translation
  el?: Translation
}

const translationsToCheck: Record<string, Locale[]> = {
  common: [Locale.EN, Locale.FR, Locale.ES],
  bc: [Locale.EN, Locale.FR],
  cut: [Locale.EN, Locale.FR],
  tilt: [Locale.EN, Locale.FR],
  clickson: [Locale.EN, Locale.FR, Locale.ES],
}

const loadTranslations = (): TranslationObj[] => {
  const translationsDir = path.join(__dirname, 'translations')
  const baseNames = ['common', 'bc', 'cut', 'tilt', 'clickson']

  return baseNames.map((baseName) => {
    const translation: Partial<TranslationObj> = { name: baseName }

    for (const lang of Object.values(Locale)) {
      const langPath = path.join(translationsDir, lang, `${baseName}.json`)
      const messages = fs.existsSync(langPath) ? JSON.parse(fs.readFileSync(langPath, 'utf8')) : null

      if (baseName === 'bc' && messages) {
        const commonPath = path.join(__dirname, '../../../../packages/common/i18n/translations', lang, 'common.json')
        const commonMessages = fs.existsSync(commonPath) ? JSON.parse(fs.readFileSync(commonPath, 'utf8')) : {}
        translation[lang] = mergeObjects({}, commonMessages, messages)
      } else {
        translation[lang] = messages
      }
    }

    return translation as TranslationObj
  })
}

const checkKeys = (translationA: Translation, translationB: Translation, path: string[], file: string) => {
  Object.keys(translationA).forEach((key) => {
    const currentPath = [...path, key].join('.')

    it(`should have translation ${currentPath} in ${file}`, () => {
      expect(translationB[key]).toBeDefined()
    })

    if (typeof translationA[key] === 'object' && translationA[key] !== null) {
      checkKeys(translationA[key], translationB[key] as Translation, [...path, key], file)
    }
  })
}

const doubleCheck = (
  translationA: Translation,
  translationB: Translation,
  path: string[],
  name: string,
  lang: Locale,
) => {
  if (translationA && translationB) {
    checkKeys(translationA, translationB, path, `lang/${name}`)
    if (translationsToCheck[name]?.includes(lang)) {
      checkKeys(translationB, translationA, path, `${lang}/${name}`)
    }
  }
}

describe('Translations', () => {
  const translations = loadTranslations()

  describe('Translations', () => {
    translations.forEach(({ name, en, fr, es, it, ro, hr, hu, el }) => {
      if (en) {
        doubleCheck(en, fr, [], name, Locale.EN)
      }
      if (es) {
        doubleCheck(es, fr, [], name, Locale.ES)
      }
      if (it) {
        doubleCheck(it, fr, [], name, Locale.IT)
      }
      if (ro) {
        doubleCheck(ro, fr, [], name, Locale.RO)
      }
      if (hr) {
        doubleCheck(hr, fr, [], name, Locale.HR)
      }
      if (hu) {
        doubleCheck(hu, fr, [], name, Locale.HU)
      }
      if (el) {
        doubleCheck(el, fr, [], name, Locale.EL)
      }
    })
  })
})
