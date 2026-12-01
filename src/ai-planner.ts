import { addDays, equipment, slotId, type AiPlanEntry, type AiRecipe, type Catalogue,
  type Equipment, type Meal, type PantryItem, type PlanSlot, type State, type Week } from './model.ts'
import { candidates, plannedBeverageCost, totals, type PlanOption } from './planner.ts'

export const aiPlanId = 'ai-weekly'
export const aiEnabled = (state: State) => state.aiSuggestions === true && state.aiConsentVersion === 1

export const aiEditable = (slot: PlanSlot, today: string) =>
  !slot.completed && !slot.skipped && slot.date >= today && !slot.meal?.nasiCampur

function recipeStock(week: Week, catalogue: Catalogue) {
  return [
    ...catalogue.ingredients.filter(item => week.settings.pantry.includes(item.id))
      .map(({ id, name, unit }) => ({ id, name, unit, quantity: null })),
    ...(week.settings.aiPantry ?? []),
  ]
}

export function aiPlanRequest(week: Week, state: State, catalogue: Catalogue, today: string, baseline?: PlanOption) {
  const meals = new Map<string, Pick<Meal, 'id' | 'name' | 'price' | 'mode' | 'tags' | 'ingredients'>>()
  const slots = week.slots.filter(slot => aiEditable(slot, today)).map(slot => ({
    id: slotId(slot),
    allowed: candidates(week, catalogue, slot).map(({ id, name, price, mode, tags, ingredients }) => {
      meals.set(id, { id, name, price, mode, tags, ingredients })
      return id
    }),
  }))
  const previous = state.weeks[addDays(week.start, -7)]
  const fixed = week.slots.filter(slot => slot.meal?.nasiCampur && !slot.completed && !slot.skipped && slot.date >= today)
  return {
    slots, meals: Array.from(meals.values()),
    fixed: fixed.map(slot => ({ slot: slotId(slot), name: slot.meal?.name, price: slot.meal?.price })),
    recentMeals: previous?.slots.flatMap(slot => !slot.skipped && slot.meal ? [{
      name: slot.meal.name, mode: slot.meal.mode, logged: Boolean(slot.completed),
    }] : []) ?? [],
    budget: week.settings.budget,
    spent: week.transactions.reduce((sum, transaction) => sum + transaction.amount, 0),
    plannedBeverageCost: plannedBeverageCost(week, today),
    preferences: { priority: week.settings.priority, tags: week.settings.tags, favourites: week.settings.favourites },
    equipment: week.settings.equipment, recipeStock: recipeStock(week, catalogue),
    ingredients: catalogue.ingredients.map(({ id, pack, price, unit }) => ({ id, pack, price, unit })),
    baseline: baseline?.slots.flatMap(slot => slot.meal && aiEditable(slot, today)
      ? [{ slot: slotId(slot), mealId: slot.meal.id }] : []) ?? [],
  }
}

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max && value.trim().length > 0
const quantity = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 999_999

function readRecipe(raw: unknown): AiRecipe | undefined {
  if (!object(raw) || !text(raw.name, 65) || !quantity(raw.minutes) || raw.minutes > 120 ||
      !Array.isArray(raw.equipment) || !raw.equipment.every(id => equipment.some(item => item.id === id)) ||
      !Array.isArray(raw.steps) || !raw.steps.length || raw.steps.length > 8 || !raw.steps.every(step => text(step, 250)) ||
      !object(raw.ingredients)) return
  const ingredients = Object.entries(raw.ingredients)
  if (!ingredients.length || ingredients.length > 12 || !ingredients.every(([id, qty]) => text(id, 80) && quantity(qty))) return
  return { name: raw.name.trim(), minutes: raw.minutes, equipment: raw.equipment as Equipment[],
    steps: raw.steps.map(step => step.trim()), ingredients: raw.ingredients as Record<string, number> }
}

export function readAiDraft(raw: unknown): AiPlanEntry[] | undefined {
  if (!object(raw) || !Array.isArray(raw.meals) || !raw.meals.length || raw.meals.length > 14) return
  const draft: AiPlanEntry[] = []
  const slots = new Set<string>()
  for (const entry of raw.meals) {
    if (!object(entry) || !text(entry.slot, 20) || slots.has(entry.slot)) return
    slots.add(entry.slot)
    if (text(entry.mealId, 90) && entry.recipe === undefined) {
      draft.push({ slot: entry.slot, mealId: entry.mealId })
    } else {
      const recipe = readRecipe(entry.recipe)
      if (!recipe || entry.mealId !== undefined) return
      draft.push({ slot: entry.slot, recipe })
    }
  }
  return draft
}

export function aiPlanOption(week: Week, catalogue: Catalogue, today: string, draft = week.aiDraft): PlanOption | undefined {
  if (!draft?.length) return
  const bySlot = new Map(draft.map(entry => [entry.slot, entry]))
  if (bySlot.size !== draft.length || draft.some(entry => !week.slots.some(slot => slotId(slot) === entry.slot))) return
  const stock = new Map(recipeStock(week, catalogue).map(item => [item.id, item]))
  const consumed = new Map<string, number>()
  for (const slot of week.slots) {
    if (!slot.completed || slot.skipped) continue
    for (const item of slot.meal?.aiPantry ?? []) consumed.set(item.id, (consumed.get(item.id) ?? 0) + item.quantity)
  }
  let suggested = 0
  const slots: PlanSlot[] = []
  for (const slot of week.slots) {
    if (!aiEditable(slot, today)) {
      slots.push(slot)
      continue
    }
    const entry = bySlot.get(slotId(slot))
    if (!entry) {
      slots.push({ ...slot, meal: undefined })
      continue
    }
    let meal: Meal | undefined
    if ('mealId' in entry) {
      meal = candidates(week, catalogue, slot).find(item => item.id === entry.mealId)
    } else {
      const recipe = entry.recipe
      if (recipe.equipment.some(id => !week.settings.equipment.includes(id))) return
      const pantry: PantryItem[] = []
      const ingredients = new Map<string, number>()
      for (const [id, amount] of Object.entries(recipe.ingredients)) {
        const item = stock.get(id)
        if (!item) return
        if (item.quantity === null) {
          ingredients.set(id, amount)
        } else {
          const used = (consumed.get(id) ?? 0) + amount
          if (used > item.quantity) return
          consumed.set(id, used)
          const personal = (week.settings.aiPantry ?? []).find(item => item.id === id)
          if (!personal) return
          pantry.push({ ...personal, quantity: amount })
        }
      }
      const value = catalogue.ingredients.reduce((sum, item) => sum + (ingredients.get(item.id) ?? 0) * item.price / item.pack, 0)
      meal = { id: 'ai/' + entry.slot, name: recipe.name, mode: 'cook', price: Math.round(value), tags: [],
        ingredients: Object.fromEntries(ingredients), aiPantry: pantry, steps: recipe.steps, detail: recipe.minutes + ' min · AI pantry recipe' }
    }
    if (!meal) return
    suggested++
    slots.push({ ...slot, meal })
  }
  if (!suggested) return
  const costs = totals({ ...week, slots }, catalogue, today)
  if (costs.projected > week.settings.budget) return
  const remaining = slots.filter(slot => !slot.completed && !slot.skipped && slot.date >= today)
  const covered = remaining.filter(slot => slot.meal)
  const modes = new Set(covered.map(slot => slot.meal?.mode))
  return { id: aiPlanId, title: 'AI weekly plan', mode: modes.size > 1 ? 'mix' : modes.has('cook') ? 'cook' : 'buy',
    slots, totals: costs, required: remaining.length, covered: covered.length }
}
