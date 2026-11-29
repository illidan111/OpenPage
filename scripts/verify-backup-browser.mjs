// Exercise the actual browser's storage backend and the portable ZIP fallback.
import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {firefox,webkit} from '@playwright/test'
const [engine,url]=process.argv.slice(2)
const browserType={firefox,webkit}[engine]
const root=await mkdtemp(join(tmpdir(),'openpage-backup-'))
const context=await browserType.launchPersistentContext(join(root,'source'),{locale:'en-US'})
let fresh
try {
  const page=await context.newPage()
  await page.goto(url)
  await page.getByRole('button',{name:'Preview Sunday Coffee'}).click()
  await page.getByRole('button',{name:'Use this template'}).click()
  const button=page.getByRole('button',{name:'Storage & backups'})
  await page.getByText('Saved in browser',{exact:true}).waitFor()
  await button.click()
  const panel=page.getByRole('dialog',{name:'Storage & backups'})
  await panel.getByRole('button',{name:'Back up now'}).click()
  await panel.getByText('Copy verified.',{exact:true}).or(panel.getByRole('alert')).first().waitFor()
  const error=(await panel.getByRole('alert').allTextContents()).join(' ')
  if (error) {
    assert.equal(engine,'webkit')
    assert.match(error,/Export an external ZIP/)
    assert.ok((await panel.innerText()).includes('No verified copy yet'))
  } else assert.ok(await page.evaluate(async()=>{
    const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('openpage-backups')
    return (await (await dir.getFileHandle('workspace-1.zip')).getFile()).size>100
  }))
  const pending=page.waitForEvent('download')
  await panel.getByRole('button',{name:'Export all (ZIP)'}).click()
  const bytes=await readFile(await (await pending).path())
  await context.close()
  fresh=await browserType.launchPersistentContext(join(root,'restored'),{locale:'en-US'})
  const dest=await fresh.newPage()
  await dest.goto(url)
  await dest.getByRole('button',{name:'Storage & backups'}).click()
  await dest.locator('input[aria-label="Workspace ZIP"]').setInputFiles({name:'OpenPage-workspace.zip',mimeType:'application/zip',buffer:bytes})
  await dest.getByText('Restored sites and design versions — 1 / 0',{exact:true}).waitFor()
  console.log(engine,fresh.browser()?.version(),error || 'OPFS write verified.', 'ZIP download and fresh-profile restore passed.')
} finally {
  await context.close()
  await fresh?.close()
  await rm(root,{recursive:true,force:true})
}
