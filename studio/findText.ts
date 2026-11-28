export interface TextMatch { start: number; end: number }
export interface FindOptions { caseSensitive: boolean; wholeWord: boolean }

export function compileSearch(query: string, options: FindOptions): RegExp | undefined {
  if (!query.length) return
  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const word = '[\\p{L}\\p{M}\\p{N}_]'
  const pattern = options.wholeWord ? '(?<!' + word + ')' + literal + '(?!' + word + ')' : literal
  return new RegExp(pattern, options.caseSensitive ? 'gu' : 'giu')
}

export function occurrences(text: string, pattern?: RegExp): TextMatch[] {
  if (!pattern) return []
  return Array.from(text.matchAll(pattern), match => ({
    start: match.index!, end: match.index! + match[0].length
  }))
}

export function substitute(text: string, matches: readonly TextMatch[], replacement: string): string {
  const pieces: string[] = []
  let tail = 0
  for (const { start, end } of matches) {
    pieces.push(text.slice(tail, start), replacement)
    tail = end
  }
  pieces.push(text.slice(tail))
  return pieces.join('')
}
