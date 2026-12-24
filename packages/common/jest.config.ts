import nextJest from 'next/jest.js'
import { nextJestBaseConfig } from './tooling/jest-config/jest.base.ts'

const createJestConfig = nextJest()({
  ...nextJestBaseConfig,
  testMatch: ['<rootDir>/**/*.test.[jt]s?(x)', '<rootDir>/**/*.spec.[jt]s?(x)'],
  setupFilesAfterEnv: ['<rootDir>/tooling/tests/unit/setupTests.ts'],
})

const jestConfig = async () => ({
  ...(await createJestConfig()),
  transformIgnorePatterns: [
    '/node_modules/(?!(marked|next-intl|use-intl|intl-messageformat|@formatjs|geist|next/(dist|src)/(client|shared/lib))/)',
    '^.+\\.module\\.(css|sass|scss)$',
  ],
})

export default jestConfig
