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
const screenIds = { 'ridge-journal': 11, 'ridge-route': 12, 'ridge-details': 13 }
const guid = localID => ({ sessionID: 12, localID })
function screen(name, x, id) {
  const frame = graph.createNode('FRAME', page.id, { name, x, width: 390, height: 704,
    fills: [paint(paper)], clipsContent: true })
  graph.updateNode(frame.id, { source: { ...frame.source, id: '12:' + screenIds[id] } })
  return frame
}
function label(parent, text, x, y, size, weight = 400, color = ink, width = Math.max(1, parent.width - x - 22), horizontalConstraint = 'STRETCH') {
  return graph.createNode('TEXT', parent.id, { name: text, text, x, y, width, horizontalConstraint, height: size * 1.48,
    fontFamily: 'Inter', fontWeight: weight, fontSize: size, fills: [paint(color)] })
}
function photo(frame, y, height) {
  graph.createNode('RECTANGLE', frame.id, { name: 'Ridge panorama', y, width: 390, height, horizontalConstraint: 'STRETCH',
    fills: [{ ...paint(pine), type: 'IMAGE', imageHash, imageScaleMode: 'FILL' }] })
}
function button(frame, text, target) {
  const hit = graph.createNode('FRAME', frame.id, { name: text, x: 24, y: 624, width: 342,
    height: 52, horizontalConstraint: 'STRETCH', cornerRadius: 12, fills: [paint(pine)] })
  const interaction = { id: guid(100 + screenIds[target]), event: { interactionType: 'ON_CLICK' },
    actions: [{ connectionType: 'INTERNAL_NODE', navigationType: 'NAVIGATE',
      transitionType: 'SMART_ANIMATE', transitionDuration: 0.45, easingType: 'INOUT_CUBIC', transitionNodeID: guid(screenIds[target]) }] }
  graph.updateNode(hit.id, { source: { ...hit.source, fig: { ...hit.source.fig,
    rawNodeFields: { prototypeInteractions: [interaction] } } } })
  label(hit, text, 16, 15, 15, 600, paper, 240)
  label(hit, '→', 302, 11, 20, 400, paper, 30, 'MAX')
}
function rule(frame, y) {
  graph.createNode('RECTANGLE', frame.id, { name: 'Divider', x: 24, y, width: 342, height: 1, horizontalConstraint: 'STRETCH',
    fills: [paint('#d5dad3')] })
}
const journal = screen('Journal', 0, 'ridge-journal')
label(journal, 'Ridge Notes', 24, 17, 20, 650, pine)
const details = graph.createNode('FRAME',journal.id,{name:'Trail details',horizontalConstraint:'MAX',x:262,y:12,width:106,height:36,cornerRadius:18,fills:[paint('#e7ede5')]})
label(details,'Trail details',16,8,13,600,pine,85)
function native(node, fields) {
  graph.updateNode(node.id,{source:{...node.source,fig:{...node.source.fig,rawNodeFields:{...node.source.fig.rawNodeFields,...fields}}}})
}
function click(node,id,action) {
  native(node,{prototypeInteractions:[{id:guid(id),event:{interactionType:'ON_CLICK'},actions:[action]}]})
}
click(details,170,{connectionType:'INTERNAL_NODE',navigationType:'OVERLAY',transitionNodeID:guid(13),transitionType:'DISSOLVE',transitionDuration:0.2,easingType:'OUT_CUBIC'})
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
const sheet=screen('Trail information',908,'ridge-details')
graph.updateNode(sheet.id,{width:330,height:222,cornerRadius:18})
native(sheet,{overlayPositionType:'CENTER',overlayBackgroundInteraction:'CLOSE_ON_CLICK_OUTSIDE',
  overlayBackgroundAppearance:{backgroundType:'SOLID_COLOR',backgroundColor:{r:0.05,g:0.08,b:0.06,a:0.38}}})
label(sheet,'TRAIL 01',22,20,11,650,muted,270)
label(sheet,'Trail information',22,43,27,650,pine,290)
label(sheet,'Distance',22,98,12,400,muted,120)
label(sheet,'7.2 km',22,119,21,600,pine,120)
label(sheet,'Ascent',172,98,12,400,muted,120)
label(sheet,'410 m',172,119,21,600,pine,120)
const dismiss=graph.createNode('FRAME',sheet.id,{name:'Done',horizontalConstraint:'STRETCH',x:22,y:166,width:286,height:38,cornerRadius:9,fills:[paint(pine)]})
label(dismiss,'Done',124,9,14,600,paper,94,'CENTER')
click(dismiss,171,{connectionType:'CLOSE'})
await writeFile(process.argv[3], await exportFigFile(graph, { documentName: 'Ridge Notes' }))
