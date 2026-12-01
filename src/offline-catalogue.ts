import { validateCatalogue } from './catalogue.ts'

const catalogueUrl = './catalogue.json'
const savedCache = () => globalThis.caches?.open('sudu:catalogue-v1').catch(() => undefined)

export async function savedCatalogue() {
  try {
    const cache = await savedCache()
    const response = await cache?.match(catalogueUrl)
    return response ? validateCatalogue(await response.json()) : undefined
  } catch {
    return undefined
  }
}

export async function fetchCatalogue(signal: AbortSignal, bundled = false) {
  if (signal.aborted) throw signal.reason
  const request = new AbortController()
  const cancel = () => request.abort()
  signal.addEventListener('abort', cancel, { once: true })
  const timeout = setTimeout(cancel, 5000)
  // Keep the precached release catalogue separate from live catalogue updates.
  try {
    const response = await fetch(bundled ? catalogueUrl : catalogueUrl + '?latest', { cache: 'no-store', signal: request.signal })
    if (!response.ok) throw new Error('Catalogue is temporarily unavailable.')
    const copy = bundled ? undefined : response.clone()
    const menu = validateCatalogue(await response.json())
    if (copy && !signal.aborted) {
      const cache = await savedCache()
      if (!signal.aborted) await cache?.put(catalogueUrl, copy).catch(() => undefined)
    }
    return menu
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', cancel)
  }
}
