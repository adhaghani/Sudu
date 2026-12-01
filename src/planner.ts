import {
  dayOfWeek, slotId,
  type Catalogue, type Dish, type Meal, type Mode, type PlanSlot, type Priority,
  type Recipe, type Week,
} from './model.ts'

interface CartLine {
  id: string
  packs: number
  required: number
  cost: number
}

export interface Totals {
  spent: number
  remaining: number
  projected: number
  portionCost: number
  cart: CartLine[]
}

export interface PlanOption {
  id: string
  mode: Mode
  title: string
  slots: PlanSlot[]
  totals: Totals
  covered: number
  required: number
}

export interface PlanResult {
  options: PlanOption[]
  cheapestComplete: PlanOption | null
  shortfall: number
  required: number
}

function addIngredients(target: Record<string, number>, ingredients?: Record<string, number>) {
  for (const [id, amount] of Object.entries(ingredients ?? {})) target[id] = (target[id] ?? 0) + amount
}

export function plannedBeverageCost(week: Week, today: string): number {
  const logged = new Set(week.transactions.filter(item => item.kind === 'beverage').map(item => item.slotId))
  return week.slots.reduce((cost, slot) => cost +
    (slot.date >= today && !logged.has(slotId(slot)) ? slot.beverage?.price ?? 0 : 0), 0)
}

export function totals(week: Week, catalogue: Catalogue, today: string): Totals {
  const planned: Record<string, number> = {}
  const completed: Record<string, number> = {}
  const owned: Record<string, number> = {}
  let boughtFoodCost = 0
  let futureStallCost = plannedBeverageCost(week, today)
  let spent = 0
  for (const transaction of week.transactions) {
    spent += transaction.amount
    if (transaction.kind === 'meal' || transaction.kind === 'beverage') boughtFoodCost += transaction.amount
    addIngredients(owned, transaction.packs)
  }
  for (const slot of week.slots) {
    if (!slot.meal || slot.skipped) continue
    if (slot.completed) {
      if (slot.meal.mode === 'cook') addIngredients(completed, slot.meal.ingredients)
    } else if (slot.date >= today) {
      if (slot.meal.mode === 'cook') addIngredients(planned, slot.meal.ingredients)
      else futureStallCost += slot.meal.price
    }
  }
  let portionCost = boughtFoodCost + futureStallCost
  const cart: CartLine[] = []
  for (const ingredient of catalogue.ingredients) {
    const used = completed[ingredient.id] ?? 0
    const required = planned[ingredient.id] ?? 0
    portionCost += Math.round((used + required) * ingredient.price / ingredient.pack)
    const inStock = Math.max(0, (owned[ingredient.id] ?? 0) - used)
    const packs = week.settings.pantry.includes(ingredient.id)
      ? 0 : Math.ceil(Math.max(0, required - inStock) / ingredient.pack)
    if (packs) cart.push({ id: ingredient.id, packs, required, cost: packs * ingredient.price })
  }
  const remaining = cart.reduce((sum, line) => sum + line.cost, futureStallCost)
  return { spent, remaining, projected: spent + remaining, portionCost, cart }
}

export function dishAvailability(dish: Dish, catalogue: Catalogue, date: string) {
  const day = dayOfWeek(date)
  const stall = catalogue.stalls.find(candidate => candidate.id === dish.stall)
  const daily = catalogue.availability.find(entry => entry.dish === dish.id && entry.date === date)
  const last = catalogue.availability.filter(entry => entry.dish === dish.id && entry.date <= date)
    .map(entry => entry.checked).sort().at(-1)
  const scheduled = (!dish.days || dish.days.includes(day)) && (!stall || stall.days.includes(day))
  const status = daily?.status ?? (!scheduled ? 'closed' : stall ? 'usual' : 'personal')
  const label = {
    available: 'Confirmed for this day', 'sold-out': 'Sold out', closed: 'Unavailable on this day',
    usual: 'Usually available', personal: 'Your meal',
  }[status]
  const shopName = stall?.name ?? (dish.shopName || dish.stall || 'Your meal')
  return { status, label, checked: daily?.checked ?? last ?? dish.checked, stall, shopName }
}

function dishMeal(dish: Dish, catalogue: Catalogue, week: Week, slot: PlanSlot): Meal | undefined {
  const { status, label, checked, stall, shopName } = dishAvailability(dish, catalogue, slot.date)
  if (!dish.slots.includes(slot.slot) || (stall && !stall.slots.includes(slot.slot)) ||
      status === 'sold-out' || status === 'closed') return
  return {
    id: dish.id, name: dish.name, mode: 'buy', price: week.settings.overrides[dish.id] ?? dish.price,
    tags: dish.tags, detail: stall ? shopName + ' · ' + stall.hours : shopName,
    availability: label, checked, photo: dish.photo,
  }
}

function recipeMeal(recipe: Recipe, catalogue: Catalogue): Meal {
  const price = catalogue.ingredients.reduce((sum, item) =>
    sum + (recipe.ingredients[item.id] ?? 0) * item.price / item.pack, 0)
  return {
    id: recipe.id, name: recipe.name, mode: 'cook', price: Math.round(price), tags: recipe.tags,
    ingredients: recipe.ingredients, detail: recipe.minutes + ' min · ' +
      recipe.equipment.map(item => item.replace('-', ' ')).join(', '), steps: recipe.steps, photo: recipe.photo,
  }
}

export function candidates(week: Week, catalogue: Catalogue, slot: PlanSlot): Meal[] {
  const buy = [...catalogue.dishes, ...week.settings.custom].flatMap(dish => {
    const meal = dishMeal(dish, catalogue, week, slot)
    return meal ? [meal] : []
  })
  const cook = catalogue.recipes
    .filter(recipe => recipe.equipment.every(item => week.settings.equipment.includes(item)))
    .map(recipe => recipeMeal(recipe, catalogue))
  return [...buy, ...cook].filter(meal => !week.settings.hidden.includes(meal.id))
}

interface Candidate {
  meals: (Meal | undefined)[]
  counts: number[]
  buy: number
  covered: number
  days: number
  lastDay: boolean
  favourite: number
  composition: number
  distinct: Set<string>
}

const base = (count: number): Candidate => ({
  meals: [], counts: Array<number>(count).fill(0), buy: 0, covered: 0, days: 0, lastDay: false,
  favourite: 0, composition: 0, distinct: new Set(),
})

export function generatePlans(week: Week, catalogue: Catalogue, today: string): PlanResult {
  const future = week.slots.filter(slot => !slot.skipped && !slot.completed && slot.date >= today)
  const original: Week = { ...week, slots: week.slots.map(slot =>
    !slot.completed && slot.date >= today ? { ...slot, meal: undefined } : slot) }
  const fixed = future.map(slot => slot.meal?.nasiCampur ? slot.meal : undefined)
  const hasFixed = fixed.some(Boolean)
  const meals = future.map((slot, index) => fixed[index] ? [] : candidates(week, catalogue, slot))
  const recipes = [...new Map(meals.flat().filter(meal => meal.mode === 'cook')
    .map(meal => [meal.id, meal])).values()]
  const spent = totals(original, catalogue, today).spent
  const limit = week.settings.budget
  const cashCache = new Map<string, number>()
  const keyCounts = (candidate: Candidate) => candidate.counts.join(',')
  const cash = (candidate: Candidate) => {
    const key = keyCounts(candidate)
    let groceryCost = cashCache.get(key)
    if (groceryCost === undefined) {
      const synthetic = recipes.flatMap((meal, index) => Array.from({ length: candidate.counts[index] },
        () => ({ date: today, slot: 'lunch' as const, meal })))
      groceryCost = totals({ ...original, slots: [...original.slots, ...synthetic] }, catalogue, today).remaining
      cashCache.set(key, groceryCost)
    }
    return spent + candidate.buy + groceryCost
  }

  function append(state: Candidate, meal: Meal | undefined, index: number): Candidate {
    const previous = index > 0 && future[index - 1].date === future[index].date && state.lastDay
    const counts = state.counts.slice()
    if (meal?.mode === 'cook') counts[recipes.findIndex(recipe => recipe.id === meal.id)]++
    return {
      meals: [...state.meals, meal], counts,
      buy: state.buy + (meal?.mode === 'buy' ? meal.price : 0),
      covered: state.covered + (meal ? 1 : 0), days: state.days + (meal && !previous ? 1 : 0),
      lastDay: Boolean(meal || previous),
      favourite: state.favourite + (meal && week.settings.favourites.includes(meal.id) ? 1 : 0),
      composition: state.composition + (meal ? week.settings.tags.filter(tag => meal.tags.includes(tag)).length : 0),
      distinct: meal ? new Set([...state.distinct, meal.id]) : state.distinct,
    }
  }

  const eligible = (index: number, mode: Mode) => meals[index].filter(meal => mode === 'mix' || meal.mode === mode)
  const score = (candidate: Candidate, priority: Priority) => {
    if (priority === 'taste') return candidate.favourite
    if (priority === 'variety') return candidate.distinct.size
    if (priority === 'composition') return candidate.composition
    return 0
  }
  const compare = (a: Candidate, b: Candidate, priority: Priority) =>
    b.days - a.days || b.covered - a.covered || score(b, priority) - score(a, priority) || cash(a) - cash(b)
  const matches = (state: Candidate, mode: Mode) => mode !== 'mix' ||
    (state.counts.some(Boolean) && state.meals.some(meal => meal?.mode === 'buy' && !meal.nasiCampur))

  function exact(mode: Mode) {
    let states = [base(recipes.length)]
    for (let index = 0; index < future.length; index++) {
      const options = eligible(index, mode)
      const bestBought = options.filter(meal => meal.mode === 'buy').sort((a, b) => a.price - b.price)[0]
      const choices = fixed[index] ? [fixed[index]] : [undefined, ...options.filter(meal => meal.mode === 'cook')]
      if (bestBought) choices.push(bestBought)
      const next = new Map<string, Candidate>()
      for (const state of states) {
        for (const meal of choices) {
          const value = append(state, meal, index)
          const key = [keyCounts(value), value.covered, value.days, value.lastDay].join('/')
          const incumbent = next.get(key)
          if (!incumbent || value.buy < incumbent.buy) next.set(key, value)
        }
      }
      states = [...next.values()]
    }
    return states.filter(state => matches(state, mode))
  }

  function preferred(mode: Mode, priority: Priority) {
    if (priority === 'cash') return []
    // shortcut: preference ranking searches 96 candidates per meal; widen only if pilot results need more choice.
    let states = [base(recipes.length)]
    for (let index = 0; index < future.length; index++) {
      const choices = fixed[index] ? [fixed[index]] : [undefined, ...eligible(index, mode)]
      const next = new Map<string, Candidate>()
      for (const state of states) {
        for (const choice of choices) {
          const candidate = append(state, choice, index)
          if (cash(candidate) > limit) continue
          const measure = priority === 'variety' ? Array.from(candidate.distinct).sort().join(',') : score(candidate, priority)
          const key = [keyCounts(candidate), candidate.covered, candidate.days, candidate.lastDay, measure].join('/')
          const incumbent = next.get(key)
          if (!incumbent || candidate.buy < incumbent.buy) next.set(key, candidate)
        }
      }
      states = Array.from(next.values()).sort((a, b) => compare(a, b, priority)).slice(0, 96)
    }
    return states.filter(state => matches(state, mode))
  }

  const labels = hasFixed ? { buy: 'Buy remaining meals', cook: 'Cook remaining meals', mix: 'Mix remaining meals' }
    : { buy: 'Buy your meals', cook: 'Cook your meals', mix: 'Mix it up' }
  function option(state: Candidate, mode: Mode, id = mode as string, title = labels[mode]): PlanOption {
    const mealsBySlot = new Map(future.map((slot, index) => [slotId(slot), state.meals[index]]))
    const slots = original.slots.map(slot => mealsBySlot.has(slotId(slot))
      ? { ...slot, meal: mealsBySlot.get(slotId(slot)) } : slot)
    return { id, mode, title, slots, totals: totals({ ...week, slots }, catalogue, today),
      covered: state.covered, required: future.length }
  }

  if (!future.length) return { options: [], cheapestComplete: null, shortfall: 0, required: 0 }
  const modes: Mode[] = recipes.length ? ['buy', 'cook', 'mix'] : ['buy']
  const exactPlans = modes.map(mode => ({ mode, states: exact(mode) }))
  const complete = exactPlans.flatMap(({ mode, states }) =>
    states.filter(state => state.covered === future.length).map(state => ({ mode, state })))
    .sort((a, b) => cash(a.state) - cash(b.state))[0]
  const options: PlanOption[] = []
  for (const { mode, states } of exactPlans) {
    const priority = recipes.length ? week.settings.priority : 'cash'
    const choice = [...states.filter(state => cash(state) <= limit), ...preferred(mode, priority)]
      .sort((a, b) => compare(a, b, priority))[0]
    if (choice && (mode === 'buy' || (mode === 'cook' ? choice.counts.some(Boolean) : choice.covered > 0))) {
      options.push(option(choice, mode, mode, recipes.length || hasFixed ? labels[mode] : 'Lowest cash spend'))
    }
    if (!recipes.length) {
      const preference = week.settings.priority !== 'cash' ? week.settings.priority :
        week.settings.favourites.length ? 'taste' : week.settings.tags.length ? 'composition' : 'variety'
      const alternative = preferred(mode, preference).sort((a, b) => compare(a, b, preference))[0]
      if (alternative?.covered &&
          alternative.meals.some((meal, index) => meal?.id !== choice?.meals[index]?.id)) {
        options.push(option(alternative, mode, 'buy-preference', hasFixed ? 'Best match for remaining meals' : 'Best match for you'))
      }
    }
  }
  if (!options.length && complete && !hasFixed && cash(base(recipes.length)) <= limit) options.push(option(base(recipes.length), 'buy'))
  return {
    options: options.sort((a, b) => b.covered - a.covered ||
      (week.settings.priority === 'cash' ? a.totals.projected - b.totals.projected : 0)),
    cheapestComplete: complete ? option(complete.state, complete.mode, 'complete', 'Cheapest complete plan') : null,
    shortfall: complete ? Math.max(0, cash(complete.state) - limit) : 0,
    required: future.length,
  }
}
