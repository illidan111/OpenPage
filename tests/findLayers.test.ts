import { expect, it } from 'vitest'
import { findLayers } from '../studio/findLayers'
import { compileSearch } from '../studio/findText'
const layer = (id: string, type = 'TEXT', patch = {}) => ({
  id, name: id, type, text: 'Buy • Buy', locked: false, visible: true, internalOnly: false, ...patch
})
const page = layer('Home', 'CANVAS'), second = layer('Other', 'CANVAS')
const children: Record<string, ReturnType<typeof layer>[]> = {
  Home: [layer('Hero', 'FRAME'), layer('Locked', 'FRAME', {locked:true}), layer('Hidden', 'FRAME', {visible:false})],
  Hero: [layer('Buy button')], Locked: [layer('Locked text')], Hidden: [layer('Hidden text')], Other: [layer('Another text')]
}
const graph = { getChildren: (id:string) => children[id] ?? [] }
const pattern = compileSearch('Buy', {caseSensitive:false, wholeWord:false})
it('returns matching layers in document order with breadcrumb, occurrence count and inherited locks', () => {
  const hits = findLayers(graph, [page,second], 'text', pattern)
  expect(hits.map(h=>[h.id,h.locked,h.matches.length])).toEqual([['Buy button',false,2],['Locked text',true,2],['Another text',false,2]])
  expect(hits[0].trail).toBe('Home / Hero')
})
it('scopes nested selections once, skips internal pages and searches names independently', () => {
  expect(findLayers(graph,[page], 'text', pattern,new Set(['Hero','Buy button'])).map(h=>h.id)).toEqual(['Buy button'])
  expect(findLayers(graph,[{...page,internalOnly:true}], 'text', pattern)).toEqual([])
  expect(findLayers(graph,[page], 'name', pattern).map(h=>h.id)).toEqual(['Buy button'])
  expect(findLayers(graph,[page], 'text', pattern,new Set())).toEqual([])
})
