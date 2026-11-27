// Run inside the pinned studio checkout. Both screens and their controls remain editable.
import { readFile, writeFile } from 'node:fs/promises'
import { exportFigFile } from '@open-pencil/core/io/formats/fig'
import { SceneGraph } from '@open-pencil/scene-graph'
import { computeImageHash } from '@open-pencil/scene-graph/images'

const graph = new SceneGraph()
const page = graph.getPages()[0]
graph.updateNode(page.id, { name: 'Trail guide' })
const bytes = new Uint8Array(await readFile(process.argv[2]))
const imageHash = computeImageHash(bytes)
graph.images.set(imageHash, bytes)

const pine = '#1c322d', ink = '#202623', paper = '#f8f8f3', muted = '#56645c'
function paint(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255)
  return { type: 'SOLID', color: { r, g, b, a: 1 }, opacity: 1, visible: true }
}
const screenIds = { 'ridge-journal': 11, 'ridge-route': 12 }
const guid = localID => ({ sessionID: 12, localID })
function screen(name, x, id) {
  const frame = graph.createNode('FRAME', page.id, { name, x, width: 390, height: 704,
    fills: [paint(paper)], clipsContent: true })
  graph.updateNode(frame.id, { source: { ...frame.source, id: '12:' + screenIds[id] } })
  return frame
}
function label(parent, text, x, y, size, weight = 400, color = ink, width = 344) {
  return graph.createNode('TEXT', parent.id, { name: text, text, x, y, width, height: size * 1.48,
    fontFamily: 'Inter', fontWeight: weight, fontSize: size, fills: [paint(color)] })
}
function photo(frame, y, height) {
  graph.createNode('RECTANGLE', frame.id, { name: 'Ridge panorama', y, width: 390, height,
    fills: [{ ...paint(pine), type: 'IMAGE', imageHash, imageScaleMode: 'FILL' }] })
}
function button(frame, text, target) {
  const hit = graph.createNode('FRAME', frame.id, { name: text, x: 24, y: 624, width: 342,
    height: 52, cornerRadius: 12, fills: [paint(pine)] })
  const interaction = { id: guid(100 + screenIds[target]), event: { interactionType: 'ON_CLICK' },
    actions: [{ connectionType: 'INTERNAL_NODE', navigationType: 'NAVIGATE',
      transitionType: 'SMART_ANIMATE', transitionDuration: 0.45, easingType: 'INOUT_CUBIC', transitionNodeID: guid(screenIds[target]) }] }
  graph.updateNode(hit.id, { source: { ...hit.source, fig: { ...hit.source.fig,
    rawNodeFields: { prototypeInteractions: [interaction] } } } })
  label(hit, text, 16, 15, 15, 600, paper, 240)
  label(hit, '→', 302, 11, 20, 400, paper, 30)
}
function rule(frame, y) {
  graph.createNode('RECTANGLE', frame.id, { name: 'Divider', x: 24, y, width: 342, height: 1,
    fills: [paint('#d5dad3')] })
}
const journal = screen('Journal', 0, 'ridge-journal')
label(journal, 'Ridge Notes', 24, 17, 20, 650, pine)
label(journal, 'FIELD JOURNAL', 257, 24, 10, 600, muted, 115)
photo(journal, 60, 295)
label(journal, 'TRAIL 01     /     ALPINE SERIES', 24, 381, 11, 650, muted)
label(journal, 'Along the', 22, 401, 46, 650, pine)
label(journal, 'high ridge.', 22, 452, 46, 650, pine)
rule(journal, 534)
label(journal, 'Distance', 24, 550, 12, 400, muted)
label(journal, '7.2 km', 24, 570, 20, 600)
label(journal, 'Ascent', 188, 550, 12, 400, muted)
label(journal, '410 m', 188, 570, 20, 600)
button(journal, 'Read field guide', 'ridge-route')

const route = screen('Field guide', 454, 'ridge-route')
label(route, 'Ridge Notes', 24, 17, 20, 650, pine)
label(route, 'FIELD GUIDE', 274, 24, 10, 600, muted, 105)
photo(route, 60, 167)
label(route, 'THE ROUTE', 24, 254, 11, 650, muted)
label(route, 'Trail notes', 22, 275, 43, 650, pine)
const stops = [
  ['01', 'Meadow trailhead', '0.0 km   ·   Grassy approach'],
  ['02', 'North saddle', '3.1 km   ·   Stone cairn'],
  ['03', 'Ridgeline lookout', '7.2 km   ·   Open panorama']
]
stops.forEach(([number, title, detail], i) => {
  const y = 352 + i * 81
  rule(route, y)
  label(route, number, 24, y + 16, 12, 600, muted, 40)
  label(route, title, 74, y + 11, 19, 600, pine, 280)
  label(route, detail, 74, y + 40, 13, 400, muted, 282)
})
button(route, 'Back to journal', 'ridge-journal')
await writeFile(process.argv[3], await exportFigFile(graph, { documentName: 'Ridge Notes' }))
