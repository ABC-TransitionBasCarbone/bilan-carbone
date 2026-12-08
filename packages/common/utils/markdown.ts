export type DescriptionSegment = { type: 'text'; content: string } | { type: 'link'; content: string; href: string }

const MARKDOWN_LINK_PATTERN = /\[([^\]]+)\]\(([^()\s]+)\)/g

export const parseMarkdownLinks = (text: string): DescriptionSegment[] => {
  const segments: DescriptionSegment[] = []
  let lastIndex = 0

  for (const match of text.matchAll(MARKDOWN_LINK_PATTERN)) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: text.slice(lastIndex, match.index) })
    }
    segments.push({ type: 'link', content: match[1], href: match[2] })
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', content: text.slice(lastIndex) })
  }

  return segments
}
