import type { State } from './model.ts'

const empty = (): State => ({ version: 1, weeks: {} })

function valid(value: unknown): value is State {
  if (!value || typeof value !== 'object') return false
  const state = value as State
  return state.version === 1 && Boolean(state.weeks) && typeof state.weeks === 'object'
}

let connection: Promise<IDBDatabase> | undefined
function database() {
  return connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('sudu', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('app')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Close other Sudu tabs and reload.'))
  })
}

export async function readState(): Promise<State> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const request = db.transaction('app').objectStore('app').get('state')
    request.onsuccess = () => {
      if (request.result === undefined) resolve(empty())
      else if (valid(request.result)) resolve(request.result)
      else reject(new Error('Saved data could not be read.'))
    }
    request.onerror = () => reject(request.error)
  })
}

export async function updateState(change: (state: State) => State): Promise<State> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('app', 'readwrite')
    const store = transaction.objectStore('app')
    const request = store.get('state')
    let next: State
    request.onsuccess = () => {
      const current = request.result
      if (current !== undefined && !valid(current)) {
        transaction.abort()
        return
      }
      next = change(current ?? empty())
      store.put(next, 'state')
    }
    transaction.oncomplete = () => resolve(next)
    transaction.onabort = () => reject(transaction.error ?? new Error('Saved data could not be updated.'))
    transaction.onerror = () => reject(transaction.error)
  })
}
