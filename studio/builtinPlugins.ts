import type { Plugin } from './pluginLibrary'
const tools = [
  [
    'snap',
    'Snap to pixel grid',
    'По пиксельной сетке',
    `for(const n of figma.currentPage.selection){n.x=Math.round(n.x);n.y=Math.round(n.y);if(n.resize)n.resize(Math.max(1,Math.round(n.width)),Math.max(1,Math.round(n.height)))}`
  ],
  [
    'space',
    'Distribute horizontally',
    'Распределить по горизонтали',
    `const nodes=[...figma.currentPage.selection].sort((a,b)=>a.x-b.x)
if(nodes.length<3 || !nodes.every(n=>n.parent.id===nodes[0].parent.id))throw Error('Select at least three layers in the same frame.')
const distance=nodes.at(-1).x+nodes.at(-1).width-nodes[0].x
const gap=(distance-nodes.reduce((s,n)=>s+n.width,0))/(nodes.length-1)
let x=nodes[0].x;for(const n of nodes){n.x=x;x+=n.width+gap}`
  ],
  [
    'rename',
    'Number selected layers',
    'Пронумеровать слои',
    `const list=figma.currentPage.selection
const prefix=list[0].name.replace(/\\s+\\d+$/,'')
list.forEach((n,i)=>n.name=prefix+' '+String(i+1).padStart(2,'0'))`
  ],
  [
    'same',
    'Select matching fills',
    'Выбрать по заливке',
    `const sample=JSON.stringify(figma.currentPage.selection[0].fills)
if(!sample || sample==='[]')throw Error('Select a layer with a fill.')
figma.currentPage.selection=figma.currentPage.findAll(n=>JSON.stringify(n.fills)===sample)`
  ]
]
export function builtins(ru: boolean): Plugin[] {
  return tools.map(([id, en, russian, body]) => ({
    id: 'openpage.' + id,
    name: ru ? russian : en,
    html: '',
    pages: {},
    commands: [],
    code:
      'if(!figma.currentPage.selection.length)throw Error(' +
      JSON.stringify(ru ? 'Выберите слои на холсте.' : 'Select layers on the canvas.') +
      ');\n' +
      body +
      '\nfigma.closePlugin()'
  }))
}
