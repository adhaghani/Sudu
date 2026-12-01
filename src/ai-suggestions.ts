import { aiEditable, aiEnabled, aiPlanOption, aiPlanRequest, readAiDraft } from './ai-planner.ts'
import { malaysiaToday, weekStart, type AiPlanEntry, type Catalogue, type State } from './model.ts'
import type { PlanOption } from './planner.ts'
import { updateState } from './storage.ts'

export async function fetchWeeklyDraft(start: string, catalogue: Catalogue, baseline?: PlanOption): Promise<{
  state: State; error?: string;
}> {
  const date = malaysiaToday()
  const lease = Date.now() + 60_000
  let requested = false
  const reserved = await updateState(state => {
    const week = state.weeks[start]
    if (!aiEnabled(state) || start !== weekStart(date) || !week?.configured || week.aiDraft ||
        (week.aiRequestUntil ?? 0) > Date.now() || !week.slots.some(slot => aiEditable(slot, date))) return state
    requested = true
    return { ...state, weeks: { ...state.weeks, [start]: { ...week, aiRequestUntil: lease } } }
  })
  if (!requested) return { state: reserved }

  let draft: AiPlanEntry[] | undefined
  let baselineDraft: AiPlanEntry[] = []
  let error: string | undefined
  try {
    const input = aiPlanRequest(reserved.weeks[start], reserved, catalogue, date, baseline)
    baselineDraft = input.baseline
    const response = await fetch('./api/ai-plan', {
      method: 'POST', signal: AbortSignal.timeout(45_000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const result = response.headers.get('content-type')?.startsWith('application/json') ? await response.json() : undefined
    if (response.ok) draft = readAiDraft(result)
    else if (response.status === 404 || response.status === 405) error = 'Start Sudu’s Node server to use AI suggestions.'
    else if (typeof result?.error === 'string') error = result.error
    if (!draft && !error) error = 'An AI draft could not be loaded. Try again when online.'
  } catch {
    error = 'An AI draft could not be loaded. Try again when online.'
  }

  const state = await updateState(saved => {
    const week = saved.weeks[start]
    if (!week || week.aiRequestUntil !== lease) return saved
    const next = { ...week, aiRequestUntil: undefined }
    const today = malaysiaToday()
    if (draft && aiEnabled(saved) && start === weekStart(today)) {
      const proposed = aiPlanOption(week, catalogue, today, draft)
      const regular = aiPlanOption(week, catalogue, today, baselineDraft)
      if (proposed && proposed.covered >= (regular?.covered ?? 0)) {
        next.aiDraft = draft
      } else if (proposed) {
        const suggestedSlots = new Set(draft.map(entry => entry.slot))
        const filled = [...draft, ...baselineDraft.filter(entry => !suggestedSlots.has(entry.slot))]
        if (aiPlanOption(week, catalogue, today, filled)) next.aiDraft = filled
      }
      if (!next.aiDraft) error = 'The AI draft did not fit your budget, shopping options or pantry quantities.'
    }
    return { ...saved, weeks: { ...saved.weeks, [start]: next } }
  })
  return { state, error }
}
