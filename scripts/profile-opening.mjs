// Profile the shipped browser entry point using the model's preparation events and settled tiles.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const [tools, address, ...files] = process.argv.slice(2)
const {chromium}=createRequire(resolve(tools,'package.json'))('@playwright/test')
const url=new URL(address)
url.searchParams.set('navigation-benchmark','')
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
  for(const file of files) {
    const sha256=createHash('sha256').update(await readFile(file)).digest('hex')
    for(let run=1;run<=3;run++) {
      const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'en-US'})
      const p=await ctx.newPage()
      await p.goto(url.href)
      const input=p.locator('input[type=file][accept*=".fig"]').first()
      await input.waitFor({state:'attached'})
      await p.evaluate(()=>document.addEventListener('input',()=>{
        const audit=window.openingAudit={start:performance.now(), events:[]}
        function phase(name) {
          if(audit.events.at(-1)?.[0]!==name) audit.events.push([name, Math.round(performance.now()-audit.start)])
        }
        const observed=new WeakSet()
        function attach() {
          let store
          try {store=window.openPencil?.getStore?.()} catch {}
          if(store && !observed.has(store)){
            observed.add(store)
            if(store.state.preparation) phase(store.state.preparation.phase)
            store.onPreparationEvent('preparation:started',p=>phase(p.phase))
            store.onPreparationEvent('preparation:updated',p=>phase(p.phase))
            store.onPreparationEvent('preparation:finished',()=>phase('prepared'))
          }
          if(!audit.done) requestAnimationFrame(attach)
        }
        attach()
      },{capture:true,once:true}))
      await input.setInputFiles(resolve(file))
      await p.waitForFunction(()=>{
        let s
        try{s=window.openPencil?.getStore?.()}catch{}
        return s && !s.state.preparation && s.graph.nodes.size>20 && window.openingAudit
      },null,{timeout:180000})
      const result=await p.evaluate(async()=>{
        await window.openPencil.test.navigation.waitForSettlement(120000)
        await new Promise(requestAnimationFrame)
        const a=window.openingAudit,s=window.openPencil.getStore()
        a.done=true
        const total=Math.round(performance.now()-a.start)
        const layers=[...s.graph.nodes.values()]
        return {total,phases:a.events,nodes:layers.length,text:layers.filter(n=>n.type==='TEXT').length,
          instances:layers.filter(n=>n.type==='INSTANCE').length,images:s.graph.images.size}
      })
      assert.ok(result.phases.length>=2)
      console.log(JSON.stringify({file,sha256,run,...result}))
      await ctx.close()
    }
  }
} finally {await browser.close()}
