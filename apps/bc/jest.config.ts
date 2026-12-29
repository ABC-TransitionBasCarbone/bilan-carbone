import nextJest from 'next/jest.js'
import { nextJestBaseConfig } from '../../packages/common/tooling/jest-config/jest.base.ts'

const createJestConfig = nextJest({ dir: './' })(nextJestBaseConfig)

const jestConfig = async () => ({
  ...(await createJestConfig()),
  transformIgnorePatterns: [
    '/node_modules/(?!(marked|next-intl|use-intl|intl-messageformat|@formatjs|geist|next/(dist|src)/(client|shared/lib))/)',
    '^.+\\.module\\.(css|sass|scss)$',
  ],
})

export default jestConfig
