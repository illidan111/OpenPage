import {test,expect,type Page} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unzipSync,strFromU8} from 'fflate'

const storage = (p:Page)=>p.getByRole('button',{name:'Storage & backups',exact:true})
const dialog = (p:Page)=>p.getByRole('dialog',{name:'Storage & backups'})
async function newSite(p:Page,name='Sunday Coffee') {
  await p.goto('/')
  await p.getByRole('button',{name:'Preview '+name,exact:true}).click()
  await p.getByRole('button',{name:'Use this template',exact:true}).click()
  await expect(storage(p)).toHaveText('Saved in browser')
}
async function download(p:Page) {
  const pending=p.waitForEvent('download')
  await dialog(p).getByRole('button',{name:'Export all (ZIP)'}).click()
  const dl=await pending
  return readFile((await dl.path())!)
}
function parts(buffer:Buffer) {
  const files=unzipSync(buffer), manifest=JSON.parse(strFromU8(files['workspace.json']))
  for(const part of manifest.parts) expect(createHash('sha256').update(files[part.path]).digest('hex')).toBe(part.sha256)
  return files
}
test('whole workspace restores sites, image bytes, active design and named history after clearing the origin',async({page,context,browser})=>{
  await newSite(page)
  const studio=await context.newPage()
  await studio.goto('/studio/')
  await studio.getByRole('button',{name:'Example · Ridge Notes'}).click()
  await expect(studio.getByRole('button',{name:'Download .fig'})).toBeEnabled()
  await studio.getByText('File',{exact:true}).first().click()
  await studio.getByText(/Save to Version History/i).first().click()
  const version=studio.locator('dialog[open]').last()
  await version.locator('input').first().fill('Archive acceptance')
  await version.getByRole('button',{name:/^Save( version)?$/i}).click()
  await expect(version.getByText('Archive acceptance',{exact:true}).first()).toBeVisible()
  await storage(page).click()
  const bytes=await download(page), original=parts(bytes)
  expect(Object.keys(original)).toContain('history.zip')
  const before=unzipSync(original['sites/0.zip'])
  expect(Object.keys(before).some(k=>k.startsWith('assets/'))).toBe(true)
  await studio.close()
  const cdp=await context.newCDPSession(page)
  await page.goto('about:blank')
  await cdp.send('Storage.clearDataForOrigin',{origin:'http://127.0.0.1:4182',storageTypes:'all'})
  await page.goto('/')
  await expect(page.getByRole('button',{name:'Start blank',exact:true})).toBeVisible()
  await storage(page).click()
  await dialog(page).locator('input[type=file]').setInputFiles({name:'workspace.zip',mimeType:'application/zip',buffer:bytes})
  await expect(dialog(page).getByRole('status')).toHaveText(/Restored sites and design versions — 1 \/ [1-9]/)
  const fresh=await browser.newContext({locale:'en-US'}), dest=await fresh.newPage()
  try {
    await dest.goto('http://127.0.0.1:4182/')
    await storage(dest).click()
    const picker=dialog(dest).locator('input[type=file]')
    await picker.setInputFiles({name:'workspace.zip',mimeType:'application/zip',buffer:bytes})
    await expect(dialog(dest).getByRole('status')).toHaveText(/Restored sites and design versions — 1 \/ [1-9]/)
    const after=parts(await download(dest))
    expect(Buffer.from(after['sites/0.zip'])).toEqual(Buffer.from(original['sites/0.zip']))
    const history1=unzipSync(original['history.zip']),history2=unzipSync(after['history.zip'])
    for(const file of Object.keys(history1).filter(k=>k.endsWith('.fig')))
      expect(createHash('sha256').update(history2[file]).digest('hex')).toBe(createHash('sha256').update(history1[file]).digest('hex'))
    await picker.setInputFiles({name:'workspace.zip',mimeType:'application/zip',buffer:bytes})
    await expect(dialog(dest).getByRole('status')).toHaveText(/0 \/ 0/)
    await dialog(dest).getByRole('button',{name:'Close dialog'}).click()
    await dest.getByRole('button',{name:'Saved projects'}).click()
    await expect(dest.getByText('Sunday Coffee',{exact:true}).first()).toBeVisible()
    await dest.goto('http://127.0.0.1:4182/studio/')
    await expect(dest.getByRole('button',{name:/Ridge Notes/}).last()).toBeVisible()
  } finally {await fresh.close()}
})
test('persistence denial, OPFS rotation, browser recovery and disk status remain distinct',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator.storage,'persist',{value:async()=>false})
    Object.defineProperty(navigator.storage,'persisted',{value:async()=>false})
    Object.defineProperty(window,'showDirectoryPicker',{configurable:true,value:async()=>navigator.storage.getDirectory()})
  })
  await newSite(page)
  await storage(page).click()
  await dialog(page).getByRole('button',{name:'Request persistence'}).click()
  await expect(dialog(page).getByRole('status')).toContainText('did not grant')
  for(let i=0;i<4;i++){
    await dialog(page).getByRole('button',{name:'Back up now'}).click()
    await expect(dialog(page).getByRole('status')).toHaveText('Copy verified.')
  }
  await expect(dialog(page).getByRole('button',{name:'Restore copy',exact:true})).toHaveCount(3)
  await expect(dialog(page).getByText(/Last verified disk copy/)).toContainText('No verified copy')
  await dialog(page).getByRole('button',{name:'Restore copy',exact:true}).first().click()
  await expect(dialog(page).getByRole('status')).toContainText('0 / 0')
  await dialog(page).getByRole('button',{name:'Connect disk folder'}).click()
  await expect(dialog(page).getByText(/Disk folder · OpenPage-/)).toBeVisible()
  await expect(dialog(page).getByText(/Last verified disk copy/)).not.toContainText('No verified copy')
  const confirmed=await dialog(page).getByText(/Last verified disk copy/).innerText()
  await page.evaluate(()=>{
    const original=FileSystemDirectoryHandle.prototype.getFileHandle
    FileSystemDirectoryHandle.prototype.getFileHandle=function(name,options){
      if(this.name.startsWith('OpenPage-') && options?.create) return Promise.reject(new DOMException('Permission revoked','NotAllowedError'))
      return original.call(this,name,options)
    }
  })
  await dialog(page).getByRole('button',{name:'Back up now'}).click()
  await expect(dialog(page).getByRole('alert')).toContainText('Browser recovery copy verified')
  await expect(dialog(page).getByText(/Last verified disk copy/)).toHaveText(confirmed)
  await dialog(page).getByRole('button',{name:'Disconnect folder'}).click()
  await expect(dialog(page).getByText(/^Browser only/)).toBeVisible()
})
test('a due interval creates an OPFS checkpoint and the browser-only dialog stays usable at two sizes',async({page})=>{
  await page.addInitScript(()=>{delete (window as any).showDirectoryPicker
    Object.defineProperty(navigator.storage,'persisted',{value:async()=>false})
  })
  await page.clock.install()
  await newSite(page)
  await storage(page).click()
  await expect(dialog(page).getByText(/Persistent browser storage · Not granted/)).toBeVisible()
  await expect(dialog(page)).toHaveScreenshot('workspace-storage.png')
  await page.setViewportSize({width:390,height:844})
  await expect(dialog(page)).toHaveScreenshot('workspace-storage-mobile.png')
  await dialog(page).getByRole('button',{name:'Close dialog'}).click()
  await page.clock.fastForward(61000)
  await expect.poll(()=>page.evaluate(async()=>{
    try {const d=await (await navigator.storage.getDirectory()).getDirectoryHandle('openpage-backups')
      return (await (await d.getFileHandle('workspace-1.zip')).getFile()).size}catch{return 0}
  })).toBeGreaterThan(100)
  await page.reload()
  await storage(page).click()
  await expect(dialog(page).getByRole('button',{name:'Restore copy'})).toHaveCount(1)
})

test('an OPFS checkpoint recovers the website after a renderer crash and loss of its working database',async({page,context})=>{
  await newSite(page)
  await storage(page).click()
  await dialog(page).getByRole('button',{name:'Back up now'}).click()
  await expect(dialog(page).getByRole('status')).toHaveText('Copy verified.')
  const cdp=await context.newCDPSession(page)
  const crash=page.waitForEvent('crash')
  void cdp.send('Page.crash').catch(()=>{})
  await crash
  await page.close()
  const recovered=await context.newPage()
  await recovered.goto('/backup.css')
  await recovered.evaluate(()=>new Promise<void>((resolve,reject)=>{
    const request=indexedDB.deleteDatabase('openpage-projects')
    request.onsuccess=()=>resolve(); request.onerror=()=>reject(request.error)
  }))
  await recovered.goto('/')
  await storage(recovered).click()
  await dialog(recovered).getByRole('button',{name:'Restore copy'}).first().click()
  await expect(dialog(recovered).getByRole('status')).toContainText('1 / 0')
  await dialog(recovered).getByRole('button',{name:'Close dialog'}).click()
  await recovered.getByRole('button',{name:'Saved projects'}).click()
  await expect(recovered.getByText('Sunday Coffee',{exact:true}).first()).toBeVisible()
})
