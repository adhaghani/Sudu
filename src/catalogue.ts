import { equipment, maxPrice, slotNames, tags, type Catalogue } from './model.ts'

const datePattern = /^\d{4}-\d{2}-\d{2}$/
const safeId = /^[a-z][a-z0-9-]*$/
const validPrice = (value: number) => Number.isSafeInteger(value) && value >= 0 && value <= maxPrice
const list = (value: unknown): value is unknown[] => Array.isArray(value)
const words = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const validDays = (days: number[]) => list(days) && days.length > 0 &&
  days.every(day => Number.isInteger(day) && day >= 0 && day <= 6)

export function validateCatalogue(raw: unknown): Catalogue {
  const data = raw as Catalogue
  if (!data || !words(data.version) || !words(data.area) || typeof data.sample !== 'boolean' ||
      !list(data.stalls) || !list(data.dishes) || !list(data.recipes) || !list(data.ingredients) ||
      !list(data.availability)) throw new Error('Catalogue is missing required fields.')
  const stallIds = new Set<string>()
  const mealIds = new Set<string>()
  const beverageIds = new Set<string>()
  const ingredientIds = new Set<string>()
  const checkedKeys = new Set<string>()
  const validSlots = (slots: unknown[]) => list(slots) && slots.length > 0 &&
    slots.every(slot => slotNames.some(value => value === slot))
  const validTags = (values: unknown[]) => list(values) && values.every(value => tags.some(tag => tag.id === value))
  const addId = (set: Set<string>, id: string) => {
    if (!words(id) || !safeId.test(id) || set.has(id)) return false
    set.add(id)
    return true
  }
  for (const stall of data.stalls) {
    if (!stall || !addId(stallIds, stall.id) || !words(stall.name) || !words(stall.hours) ||
        !validSlots(stall.slots) || !validDays(stall.days)) throw new Error('Invalid stall: ' + stall?.id)
    const menu = stall.nasiCampur
    if (menu === undefined) continue
    const itemIds = new Set<string>()
    if (!list(menu) || !menu.length || !menu.every(item => item &&
        addId(itemIds, item.id) && words(item.name) && validPrice(item.price))) {
      throw new Error('Invalid nasi campur menu: ' + stall.id)
    }
  }
  for (const ingredient of data.ingredients) {
    if (!ingredient || !addId(ingredientIds, ingredient.id) || !words(ingredient.name) ||
        !words(ingredient.unit) || !Number.isSafeInteger(ingredient.pack) || ingredient.pack <= 0 ||
        !validPrice(ingredient.price)) throw new Error('Invalid ingredient: ' + ingredient?.id)
  }
  for (const dish of data.dishes) {
    if (!dish || !addId(mealIds, dish.id) || !stallIds.has(dish.stall) || !words(dish.name) ||
        !validPrice(dish.price) || !validSlots(dish.slots) || !validTags(dish.tags) ||
        (dish.days && !validDays(dish.days)) || (dish.photo && !safeId.test(dish.photo)) ||
        (dish.checked && !datePattern.test(dish.checked))) throw new Error('Invalid dish: ' + dish?.id)
  }
  if (data.beverages !== undefined && (!list(data.beverages) || !data.beverages.every(item =>
    item && addId(beverageIds, item.id) && words(item.name) && validPrice(item.price)))) {
    throw new Error('Invalid beverage list.')
  }
  for (const recipe of data.recipes) {
    if (!recipe || !addId(mealIds, recipe.id) || !words(recipe.name) ||
        !list(recipe.equipment) || !recipe.equipment.length ||
        !recipe.equipment.every(value => equipment.some(item => item.id === value)) ||
        !Number.isSafeInteger(recipe.minutes) || recipe.minutes <= 0 || !validTags(recipe.tags) ||
        !list(recipe.steps) || !recipe.steps.length || !recipe.steps.every(words) ||
        !recipe.ingredients || !Object.keys(recipe.ingredients).length ||
        !Object.entries(recipe.ingredients).every(([id, qty]) =>
          ingredientIds.has(id) && Number.isSafeInteger(qty) && qty > 0) ||
        (recipe.photo && !safeId.test(recipe.photo))) throw new Error('Invalid recipe: ' + recipe?.id)
  }
  for (const row of data.availability) {
    const key = row?.dish + '/' + row?.date
    if (!row || !data.dishes.some(dish => dish.id === row.dish) || !datePattern.test(row.date) ||
        !datePattern.test(row.checked) || !['available', 'sold-out', 'closed'].includes(row.status) ||
        checkedKeys.has(key)) throw new Error('Invalid availability: ' + key)
    checkedKeys.add(key)
  }
  return data
}
