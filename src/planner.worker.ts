import { generatePlans } from './planner.ts'
import type { Catalogue, Week } from './model.ts'

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<{ id: number; week: Week; catalogue: Catalogue; today: string }>) => void) | null
  postMessage: (message: unknown) => void
}
scope.onmessage = ({ data }) => {
  try {
    scope.postMessage({ id: data.id, result: generatePlans(data.week, data.catalogue, data.today) })
  } catch {
    scope.postMessage({ id: data.id, error: 'Sudu could not compare plans. Try again.' })
  }
}
