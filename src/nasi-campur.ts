import { dayOfWeek, maxPrice, type Catalogue, type Meal, type PlanSlot, type Stall } from './model.ts'

export const maxPortions = 9

export function nasiCampurStalls(catalogue: Catalogue, slot: Pick<PlanSlot, 'date' | 'slot'>): Stall[] {
  const day = dayOfWeek(slot.date)
  return catalogue.stalls.filter(stall => stall.nasiCampur?.length &&
    stall.days.includes(day) && stall.slots.includes(slot.slot))
}

export function nasiCampurMeal(stall: Stall, quantities: ReadonlyMap<string, number>): Meal | undefined {
  const menu = new Map(stall.nasiCampur?.map(item => [item.id, item]))
  const items: NonNullable<Meal['nasiCampur']>['items'] = []
  let price = 0
  for (const [id, quantity] of quantities) {
    const item = menu.get(id)
    if (!item || !Number.isInteger(quantity) || quantity < 0 || quantity > maxPortions) return
    if (quantity === 0) continue
    items.push({ ...item, quantity })
    price += item.price * quantity
  }
  if (!items.length || price > maxPrice) return
  return {
    id: 'nasi-campur/' + stall.id, name: 'Nasi campur', mode: 'buy', price, tags: [],
    detail: stall.name + ' · ' + stall.hours, nasiCampur: { stallId: stall.id, items },
  }
}
