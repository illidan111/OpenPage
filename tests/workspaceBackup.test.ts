import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { unzipSync, zipSync } from 'fflate'
import { newProject, type Bundle } from '../src/model'
import { openStorage, insertRestoredProjects, listProjects } from '../src/storage'
import { createWorkspaceArchive, restoreWorkspace, unpackWorkspace } from '../src/workspaceArchive'
import { saveWorkingDesign, preference, setPreference } from '../src/backupDatabase'
import { writeCopy, copyName, intervalMinutes } from '../src/backupTargets'
import { listVersions, readVersion } from '../studio/versionStore'
import { parseLibraries, restoreLibraries, exportLibraries } from '../src/workspaceLibraries'
const fresh = () => vi.stubGlobal('indexedDB',new IDBFactory())
beforeEach(fresh)
afterEach(()=>vi.unstubAllGlobals())
async function seed(name='Journal', id='site-backup') {
  const project=newProject(name)
  project.id=id
  const bundle:Bundle={project,files:new Map()}
  const db=await openStorage()
  try {await insertRestoredProjects(db,[bundle])} finally {db.close()}
}
it('restores several projects, captured designs and exact native bytes to an empty profile, idempotently',async()=>{
  await seed(); await seed('Guide','site-guide')
  await saveWorkingDesign({id:'draft-a',name:'Map',updated:42,bytes:new Uint8Array([80,75,1,2])})
  const first=await createWorkspaceArchive(), second=await createWorkspaceArchive()
  expect(first.fingerprint).toBe(second.fingerprint)
  fresh()
  const blob=new Blob([first.bytes])
  expect(await restoreWorkspace(blob)).toEqual({sites:2,versions:1})
  expect(await restoreWorkspace(blob)).toEqual({sites:0,versions:0})
  const versions=await listVersions()
  expect(await readVersion(versions[0].id)).toEqual(new Uint8Array([80,75,1,2]))
})
it('preserves a newer local project and adds a repeatable named recovery copy',async()=>{
  await seed()
  const backup=await createWorkspaceArchive()
  fresh()
  await seed('Newer')
  expect((await restoreWorkspace(new Blob([backup.bytes]))).sites).toBe(1)
  expect((await restoreWorkspace(new Blob([backup.bytes]))).sites).toBe(0)
  const db=await openStorage()
  try {expect((await listProjects(db)).map(p=>p.name).sort()).toEqual(['Journal (restored)','Newer'])} finally {db.close()}
})
it('rejects a corrupt part before writing any projects',async()=>{
  await seed(); await seed('Guide','site-guide')
  const parts=unzipSync((await createWorkspaceArchive()).bytes)
  parts['sites/1.zip'][10]^=1
  fresh()
  await expect(restoreWorkspace(new Blob([zipSync(parts)]))).rejects.toThrow('SHA-256')
  const db=await openStorage()
  try {expect(await listProjects(db)).toHaveLength(0)} finally {db.close()}
  await expect(unpackWorkspace(new Blob([new Uint8Array([1,2])]))).rejects.toThrow()
})
it('round trips an immutable library revision including the original image bytes',async()=>{
  const data={revisions:[{libraryId:'ui',revisionId:'r1',revision:{manifest:{libraryId:'ui',revisionId:'r1'},
    graph:{nodes:[],images:[['photo',new Uint8Array([0,42,255])]]}}}],heads:[['ui',{latestRevisionId:'r1'}]]}
  await restoreLibraries(data as Parameters<typeof restoreLibraries>[0])
  const bytes=await exportLibraries()
  expect(parseLibraries(bytes!)).toEqual(data)
  fresh();await restoreLibraries(parseLibraries(bytes!));await restoreLibraries(parseLibraries(bytes!))
  expect(await exportLibraries()).toEqual(bytes)
})
it('records settings separately from browser copies and rejects a disk write that fails verification',async()=>{
  expect(await intervalMinutes()).toBe(5)
  await setPreference('minutes',1)
  expect(await intervalMinutes()).toBe(1)
  const close=vi.fn(), write=vi.fn()
  const getFileHandle=vi.fn(async()=>({createWritable:async()=>({write,close}),getFile:async()=>new File(['wrong'],'disk.zip')}))
  await expect(writeCopy({getFileHandle} as unknown as FileSystemDirectoryHandle,1,new Uint8Array([1,2]))).rejects.toThrow('checksum')
  expect(getFileHandle).toHaveBeenCalledWith(copyName(1),{create:true})
  expect(close).toHaveBeenCalled()
  expect(await preference('disk')).toBeUndefined()
})
