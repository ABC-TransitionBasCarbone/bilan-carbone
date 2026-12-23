import createNextIntlPlugin from 'next-intl/plugin'
import path from 'path'
import { fileURLToPath } from 'url'

const withNextIntl = createNextIntlPlugin()
const monorepoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const bucketName = process.env.SCW_BUCKET_NAME
const region = process.env.SCW_REGION
const scalewayUrl = `${bucketName}.s3.${region}.scw.cloud`

/** @type {import('next').NextConfig} */
const nextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  reactCompiler: {
    compilationMode: 'annotation',
  },
  output: 'standalone', // we use the standalone output to be able to reduce bundle size by copying only the necessary assets in the standalone folder (see copy-assets.js)
  turbopack: {
    resolveAlias: {
      underscore: 'lodash',
      // NOTE: while the package is not published to npm, we use a local path
      '@abc-transitionbascarbone/publicodes-packages/count':
        '../../packages/publicodes-packages/publicodes-count/publicodes-build/',
      '@abc-transitionbascarbone/publicodes-packages/clickson':
        '../../packages/publicodes-packages/publicodes-clickson/publicodes-build/',
      '@abc-transitionbascarbone/publicodes-packages/tilt':
        '../../packages/publicodes-packages/publicodes-tilt/publicodes-build/',
      // '@publicodes/forms': '../../publicodes/publicodes/packages/forms/src/',
    },
    resolveExtensions: ['.tsx', '.ts', '.jsx', '.js', '.json'],
    root: monorepoRoot,
  },
  images: {
    remotePatterns: [{ hostname: scalewayUrl }],
  },
  transpilePackages: ['mui-color-input', '@abc-transitionbascarbone/publicodes-packages', '@publicodes/forms'],
  reactStrictMode: true,
  headers: async () => [
    {
      source: '/(.*)',
      headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }],
    },
  ],
}

export default withNextIntl(nextConfig)
