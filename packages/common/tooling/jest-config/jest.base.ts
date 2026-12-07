import type { Config } from 'jest'

export const nextJestBaseConfig: Config = {
  preset: 'ts-jest',
  coverageProvider: 'v8',
  testEnvironment: 'jsdom',
  roots: ['<rootDir>', '<rootDir>/../../packages/common'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx'],
  testMatch: [
    '<rootDir>/src/tests/unit/**/*.test.ts',
    '<rootDir>/src/**/*.test.*',
    '<rootDir>/../../packages/common/**/*.test.*',
  ],
  testPathIgnorePatterns: ['config-or-delete-cron\\.test\\.js$'],
  setupFilesAfterEnv: ['<rootDir>/src/tests/unit/setupTests.ts'],
  // Add more setup options before each test is run
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
}
