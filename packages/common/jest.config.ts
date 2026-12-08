import nextJest from 'next/jest.js'
import { nextJestBaseConfig } from './tooling/jest-config/jest.base.ts'

export default nextJest({ dir: './' })({
  ...nextJestBaseConfig,
  testMatch: ['<rootDir>/**/*.test.[jt]s?(x)', '<rootDir>/**/*.spec.[jt]s?(x)'],
  testPathIgnorePatterns: ['/node_modules/', 'config-or-delete-cron\\.test\\.js$'],
  setupFilesAfterEnv: ['<rootDir>/tooling/tests/unit/setupTests.ts'],
})
