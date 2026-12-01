export type Equipment = 'kettle' | 'microwave' | 'rice-cooker' | 'fridge'
export type Slot = 'lunch' | 'dinner'
export type Tag = 'protein' | 'vegetables' | 'vegetarian'
export type Priority = 'cash' | 'taste' | 'variety' | 'composition'
export type Mode = 'buy' | 'cook' | 'mix'
export type Status = 'available' | 'sold-out' | 'closed'

export interface Ingredient {
  id: string
  name: string
  unit: string
  pack: number
  price: number
}

export interface Dish {
  id: string
  name: string
  stall: string
  shopName?: string
  price: number
  slots: Slot[]
  tags: Tag[]
  days?: number[]
  checked?: string
  photo?: string
}

export interface Recipe {
  id: string
  name: string
  equipment: Equipment[]
  ingredients: Record<string, number>
  tags: Tag[]
  minutes: number
  steps: string[]
  photo?: string
}

export interface NasiCampurItem {
  id: string
  name: string
  price: number
}

export interface Beverage {
  id: string
  name: string
  price: number
}

export const pantryUnits = ['packs', 'pcs', 'g', 'ml'] as const

export interface PantryItem {
  id: string
  name: string
  quantity: number
  unit: typeof pantryUnits[number]
}

export interface AiRecipe {
  name: string
  equipment: Equipment[]
  ingredients: Record<string, number>
  minutes: number
  steps: string[]
}

export type AiPlanEntry = { slot: string } & ({ mealId: string } | { recipe: AiRecipe })

export interface Stall {
  id: string
  name: string
  hours: string
  days: number[]
  slots: Slot[]
  nasiCampur?: NasiCampurItem[]
}

export interface Catalogue {
  version: string
  area: string
  sample: boolean
  stalls: Stall[]
  dishes: Dish[]
  beverages?: Beverage[]
  recipes: Recipe[]
  ingredients: Ingredient[]
  availability: { dish: string; date: string; status: Status; checked: string }[]
}

export interface Meal {
  id: string
  name: string
  mode: 'buy' | 'cook'
  price: number
  tags: Tag[]
  ingredients?: Record<string, number>
  detail: string
  availability?: string
  checked?: string
  steps?: string[]
  photo?: string
  aiPantry?: PantryItem[]
  nasiCampur?: {
    stallId: string
    items: (NasiCampurItem & { quantity: number })[]
  }
}

export interface PlanSlot {
  date: string
  slot: Slot
  meal?: Meal
  beverage?: Beverage
  skipped?: boolean
  completed?: boolean
}

export interface Settings {
  budget: number
  equipment: Equipment[]
  priority: Priority
  tags: Tag[]
  favourites: string[]
  hidden: string[]
  pantry: string[]
  aiPantry?: PantryItem[]
  custom: Dish[]
  overrides: Record<string, number>
}

export interface Transaction {
  id: string
  date: string
  name: string
  kind: 'groceries' | 'meal' | 'beverage' | 'earlier'
  amount: number
  packs?: Record<string, number>
  groceryItems?: string[]
  slotId?: string
}

export interface Week {
  start: string
  settings: Settings
  slots: PlanSlot[]
  transactions: Transaction[]
  selected: boolean
  configured: boolean
  aiDraft?: AiPlanEntry[]
  aiRequestUntil?: number
}

export interface State {
  version: 1
  weeks: Record<string, Week>
  aiSuggestions?: boolean
  aiConsentVersion?: 1
}

export const weekDays = [0, 1, 2, 3, 4, 5, 6]
export const slotNames = ['lunch', 'dinner'] as const
export const priorities: { id: Priority; name: string; description: string }[] = [
  { id: 'cash', name: 'Lowest cash', description: 'Pay the least this week' },
  { id: 'taste', name: 'Favourites', description: 'See more of what you like' },
  { id: 'variety', name: 'Variety', description: 'Repeat fewer dishes' },
  { id: 'composition', name: 'Food choices', description: 'Match your selected food tags' },
]
export const equipment: { id: Equipment; name: string }[] = [
  { id: 'kettle', name: 'Kettle' },
  { id: 'microwave', name: 'Microwave' },
  { id: 'rice-cooker', name: 'Rice cooker' },
  { id: 'fridge', name: 'Fridge' },
]
export const tags: { id: Tag; name: string }[] = [
  { id: 'protein', name: 'Protein source' },
  { id: 'vegetables', name: 'Vegetables' },
  { id: 'vegetarian', name: 'Vegetarian' },
]

export function malaysiaToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-')
}

export function addDays(date: string, count: number): string {
  const day = new Date(date + 'T00:00:00Z')
  day.setUTCDate(day.getUTCDate() + count)
  return day.toISOString().slice(0, 10)
}

export function dayOfWeek(date: string): number {
  return (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7
}

export const weekStart = (date: string) => addDays(date, -dayOfWeek(date))
export const slotId = (slot: Pick<PlanSlot, 'date' | 'slot'>) => slot.date + '/' + slot.slot

export function weekNavigation(weeks: State['weeks'], start: string, current: string) {
  const history = Object.keys(weeks).filter(date => {
    if (date >= current) return false
    const week = weeks[date]
    return week.configured || week.transactions.some(item => item.kind === 'meal' || item.kind === 'beverage') ||
      week.slots.some(slot => slot.completed && slot.meal)
  }).sort()
  return {
    previous: start > current ? addDays(start, -7) : history.findLast(date => date < start),
    next: start >= current ? addDays(start, 7) : history.find(date => date > start) ?? current,
  }
}

export function formatDate(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-MY', { ...options, timeZone: 'UTC' })
    .format(new Date(date + 'T00:00:00Z'))
}

export const money = (sen: number) => 'RM' + (sen / 100).toFixed(2)
export const inputMoney = (sen: number) => (sen / 100).toFixed(2)
export const maxPrice = 9_999_999

export function parseMoney(raw: string): number | undefined {
  const value = raw.trim()
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(value)) return undefined
  const [ringgit, sen = ''] = value.split('.')
  return Number(ringgit) * 100 + Number(sen.padEnd(2, '0'))
}

export function newWeek(start: string, previous?: Settings): Week {
  return {
    start,
    settings: previous ? { ...structuredClone(previous), pantry: [], aiPantry: [] } : {
      budget: 0, equipment: [], priority: 'cash', tags: [],
      favourites: [], hidden: [], pantry: [], custom: [], overrides: {},
    },
    slots: weekDays.flatMap(offset => slotNames.map(slot => ({ date: addDays(start, offset), slot }))),
    transactions: [],
    selected: false,
    configured: false,
  }
}
