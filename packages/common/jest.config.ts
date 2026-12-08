import nextJest from 'next/jest.js'
import { nextJestBaseConfig } from './tooling/jest-config/jest.base.ts'

export default nextJest()({
  ...nextJestBaseConfig,
  testMatch: ['<rootDir>/**/*.test.[jt]s?(x)', '<rootDir>/**/*.spec.[jt]s?(x)'],
  setupFilesAfterEnv: ['<rootDir>/tooling/tests/unit/setupTests.ts'],
})
