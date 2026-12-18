import type { Config } from 'jest'

export const nextJestBaseConfig: Config = {
  coverageProvider: 'v8',
  testEnvironment: 'jsdom',
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx'],
  testMatch: ['<rootDir>/src/**/*.test.*'],
  setupFilesAfterEnv: ['<rootDir>/src/tests/unit/setupTests.ts'],
  // Add more setup options before each test is run
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
}
