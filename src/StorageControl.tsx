import { useEffect, useRef, useState } from 'react'
import { Modal } from './Modal'
import { preference, setPreference } from './backupDatabase'
import { joinBackups, flushEditors } from './backupPeers'
import type { CopyInfo, Location } from './backupTargets'

const ru = () => (document.documentElement.lang === 'ru' || navigator.language.startsWith('ru'))
const t = (en: string, other: string) => ru() ? other : en
const stamp = (ms?: number) => ms ? new Date(ms).toLocaleString() : t('No verified copy yet','Подтверждённой копии пока нет')
type Props = { prepare: () => Promise<void>; studio?: boolean; saved?: boolean; onRestore?: () => void }

export function StorageControl({prepare, studio, saved, onRestore}: Props) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(''), [error, setError] = useState('')
  const [disk, setDisk] = useState<CopyInfo>(), [folder, setFolder] = useState('')
  const [downloaded, setDownloaded] = useState<number>(), [minutes, setMinutes] = useState(5)
  const [persisted, setPersisted] = useState<boolean>(), [copies, setCopies] = useState<{slot:number;file:File}[]>([])
  const [source, setSource] = useState<Location>('browser')
  const file = useRef<HTMLInputElement>(null), latest = useRef(prepare), working = useRef(false)
  latest.current = prepare
  async function refresh() {
    const [copy, handle, last, interval, persisted] = await Promise.all([
      preference<CopyInfo>('disk'), preference<FileSystemDirectoryHandle>('directory'), preference<number>('download'),
      preference<number>('minutes'), navigator.storage?.persisted?.().catch(() => undefined),
    ])
    setDisk(copy); setFolder(handle?.name ?? ''); setDownloaded(last); setMinutes(interval ?? 5); setPersisted(persisted)
    if (studio) {
      document.documentElement.dataset.openpageDiskAt = String(copy?.at ?? '')
      window.dispatchEvent(new Event('openpage:backup-status'))
    }
  }
  async function history(place: Location) {
    const { availableCopies } = await import('./backupTargets')
    setCopies(await availableCopies(place))
  }
  useEffect(() => {
    const leave = joinBackups(() => latest.current())
    let active = true, timer: ReturnType<typeof setTimeout>
    async function tick() {
      try {
        const { backupNow } = await import('./backupTargets')
        if (!working.current) await backupNow()
        if (active) await refresh()
      } catch (e) { if (active) setError(String(e instanceof Error ? e.message : e)) }
      finally { if (active) timer = setTimeout(tick, 60000) }
    }
    void refresh().catch(e => setError(String(e)))
    void Promise.all([preference('disk'), preference('browser')]).then(copies => {
      if (active) timer = setTimeout(tick, copies.some(Boolean) ? 3000 : 60000)
    }).catch(e => { if (active) setError(String(e)) })
    const show = () => setOpen(true)
    window.addEventListener('openpage:storage',show)
    return () => { active=false; clearTimeout(timer); leave(); window.removeEventListener('openpage:storage',show) }
  }, [])
  useEffect(() => {
    if (open) { void refresh().catch(e => setError(String(e))); void history(source).catch(e => { setCopies([]); setError(String(e.message ?? e)) }) }
  }, [open,source])
  async function task(fn: () => Promise<void>) {
    if (working.current) return
    working.current = true; setBusy(true); setError(''); setMessage('')
    try { await fn(); await refresh(); await history(source).catch(() => setCopies([])) }
    catch (e) { if (!(e instanceof DOMException && e.name==='AbortError')) setError(e instanceof Error ? e.message : String(e)) }
    finally { working.current=false; setBusy(false) }
  }
  async function download() {
    await flushEditors()
    const {createWorkspaceArchive} = await import('./workspaceArchive')
    const {bytes} = await createWorkspaceArchive()
    const url = URL.createObjectURL(new Blob([bytes],{type:'application/zip'}))
    const link=document.createElement('a'); link.href=url; link.download='OpenPage-workspace.zip'; link.click()
    setTimeout(()=>URL.revokeObjectURL(url),60000)
    await setPreference('download',Date.now())
    setMessage(t('Download requested. Keep the ZIP outside this browser.','Загрузка запрошена. Сохраните ZIP вне браузера.'))
  }
  async function restore(blob: Blob) {
    await flushEditors()
    const {restoreWorkspace} = await import('./workspaceArchive')
    const result=await restoreWorkspace(blob)
    setMessage(t('Restored sites and design versions','Восстановлено сайтов и версий макетов') + ' — ' + result.sites + ' / ' + result.versions)
    onRestore?.()
  }
  const title=t('Storage & backups','Хранение и копии')
  return <>
    {!studio && <button className="op-storage-button" aria-label={title} title={title} onClick={()=>setOpen(true)}>
      {saved ? t('Saved in browser','Сохранено в браузере') : title}
      {disk && <small className="op-disk-date">{t('Disk copy','Копия на диске')} · {stamp(disk.at)}</small>}{error ? ' ⚠' : ''}
    </button>}
    {studio && error && !open && <button className="op-backup-warning" onClick={()=>setOpen(true)}>{t('Check backup','Проверить копию')}</button>}
    {open && <Modal title={title} onClose={()=>{if(!busy)setOpen(false)}} className="op-storage-dialog">
      <section><strong>{t('Workspace','Рабочее пространство')}</strong>
        <p>{t('Sites, images, local design copies, version history and published component libraries.','Сайты, изображения, локальные копии макетов, история версий и опубликованные библиотеки компонентов.')}</p>
        <button disabled={busy} onClick={()=>void task(download)}>{t('Export all (ZIP)','Экспорт всего (ZIP)')}</button>
        <button disabled={busy} onClick={()=>file.current?.click()}>{t('Restore from ZIP','Восстановить из ZIP')}</button>
        <input type="file" accept=".zip" hidden ref={file} aria-label="Workspace ZIP" onChange={e=>{const selected=e.target.files?.[0];e.target.value='';if(selected)void task(()=>restore(selected))}}/>
      </section>
      <section><strong>{t('Storage location','Место хранения')}</strong>
        <p>{folder ? t('Disk folder','Папка на диске') + ' · ' + folder : t('Browser only. Clearing site data removes local projects and recovery files.','Только в браузере. Очистка данных сайта удаляет проекты и файлы восстановления.')}</p>
        <p>{t('Last verified disk copy','Последняя проверенная копия на диске')} · {stamp(disk?.at)}</p>
        {downloaded && <p>{t('Last download requested','Последний запрос на скачивание')} · {stamp(downloaded)}</p>}
        <p>{t('Persistent browser storage','Постоянное хранилище браузера')} · {persisted === undefined ? t('Unknown','Неизвестно') : persisted ? t('Granted','Разрешено') : t('Not granted','Не разрешено')}</p>
        {!persisted && !!navigator.storage?.persist && <button disabled={busy} onClick={()=>void task(async()=>{
          const granted=await navigator.storage.persist()
          setMessage(granted?t('Browser retained storage permission.','Браузер разрешил постоянное хранение.'):t('Browser did not grant persistence. Keep an external ZIP.','Браузер не дал разрешения. Сохраните внешний ZIP.'))
        })}>{t('Request persistence','Запросить постоянное хранение')}</button>}
        {'showDirectoryPicker' in window && <button disabled={busy} onClick={()=>void task(async()=>{
          const {chooseFolder,backupNow}=await import('./backupTargets'); await chooseFolder(); await refresh(); await backupNow(true);setSource('disk')
        })}>{folder?t('Change disk folder','Сменить папку'):t('Connect disk folder','Подключить папку')}</button>}
        {folder && <button disabled={busy} onClick={()=>void task(async()=>{await setPreference('directory',null);setSource('browser')})}>{t('Disconnect folder','Отключить папку')}</button>}
      </section>
      <section><strong>{t('Automatic backups','Автоматические копии')}</strong>
        <p>{t('Three rotating copies while an editor is open. Without a connected folder they stay in browser recovery storage (OPFS).','Три последние копии, пока открыт редактор. Без подключённой папки они хранятся внутри браузера (OPFS).')}</p>
        <label>{t('Interval','Интервал')} <select value={minutes} disabled={busy} onChange={e=>{const n=Number(e.target.value);void task(async()=>{await setPreference('minutes',n);setMinutes(n)})}}>
          {[1,5,15].map(n=><option value={n} key={n}>{n} {t('min','мин')}</option>)}</select></label>
        <button disabled={busy} onClick={()=>void task(async()=>{const {backupNow}=await import('./backupTargets');const target=await backupNow(true); if(target)setSource(target); setMessage(target?t('Copy verified.','Копия проверена.'):t('Nothing to back up yet.','Пока нет данных для копии.'))})}>{t('Back up now','Создать копию')}</button>
        {!folder && (!downloaded || Date.now()-downloaded>86400000) && <p>{t('Keep an external backup. Export the workspace ZIP.','Сохраните внешнюю копию с помощью экспорта ZIP.')}</p>}
        {folder && <label>{t('Recovery source','Источник восстановления')} <select value={source} onChange={e=>setSource(e.target.value as Location)}><option value="browser">OPFS</option><option value="disk">{t('Disk','Диск')}</option></select></label>}
        {copies.map(({slot,file})=><div key={slot} className="op-copy-row"><span>{stamp(file.lastModified)}</span><button disabled={busy} onClick={()=>void task(()=>restore(file))}>{t('Restore copy','Восстановить копию')}</button></div>)}
      </section>
      <p role="status" aria-live="polite">{busy?t('Working…','Выполняется…'):message}</p>{error && <p role="alert">{error}</p>}
    </Modal>}
  </>
}
