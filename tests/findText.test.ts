import { describe, expect, it } from 'vitest'
import { compileSearch, occurrences, substitute } from '../studio/findText'
const options = { caseSensitive: false, wholeWord: false }
describe('finding design copy', () => {
  it('finds literal punctuation, including UTF-16 offsets, and treats replacement tokens literally', () => {
    const text = '🪵 [$] then [$]'
    const hits = occurrences(text, compileSearch('[$]', options))
    expect(hits).toEqual([{ start: 3, end: 6 }, { start: 12, end: 15 }])
    expect(substitute(text, hits, '$&')).toBe('🪵 $& then $&')
  })
  it('uses Unicode word boundaries and preserves match positions through case folding', () => {
    const text = 'Тур туризм Эко_тур (тур) İX K'
    expect(occurrences(text, compileSearch('тур', { ...options, wholeWord: true })).length).toBe(2)
    expect(occurrences(text, compileSearch('тур', { caseSensitive: true, wholeWord: true })).length).toBe(1)
    const hits = occurrences(text, compileSearch('k', options))
    expect(substitute(text, hits, 'K')).toBe(text.slice(0, -1) + 'K')
  })
  it('supports deletions, empty searches and non-overlapping hits', () => {
    expect(occurrences('aaa', compileSearch('', options))).toEqual([])
    expect(substitute('aaaaa', occurrences('aaaaa', compileSearch('aa', options)), '')).toBe('a')
  })
})
