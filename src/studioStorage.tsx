import { createRoot } from 'react-dom/client'
import { StorageControl } from './StorageControl'
import { saveWorkingDesign } from './backupDatabase'

declare global {
  interface Window { openpageBackup?: { flush?: (save: typeof saveWorkingDesign) => Promise<void> } }
}
const host = document.createElement('div')
document.body.appendChild(host)
createRoot(host).render(<StorageControl studio prepare={async()=>{
  await window.openpageBackup?.flush?.(saveWorkingDesign)
}} />)
