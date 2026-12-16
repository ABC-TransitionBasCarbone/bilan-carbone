import { readFileSync, writeFileSync } from 'node:fs'

const tokens = JSON.parse(readFileSync(new URL('../src/constants/category-colors.json', import.meta.url), 'utf8'))
const variables = Object.entries(tokens).map(([category, color]) => `  --mip-category-${category}: ${color};`)
const css = `/* Generated from category-colors.json; run node scripts/generate-category-colors.mjs. */\n:root {\n${variables.join('\n')}\n}\n`

writeFileSync(new URL('../src/css/category-colors.generated.css', import.meta.url), css)
