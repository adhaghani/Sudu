import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { addDays, malaysiaToday, newWeek, parseMoney, weekNavigation, weekStart } from '../src/model.ts'
import { validateCatalogue } from '../src/catalogue.ts'
import { nasiCampurMeal, nasiCampurStalls } from '../src/nasi-campur.ts'
import { aiEnabled, aiPlanOption, aiPlanRequest, readAiDraft } from '../src/ai-planner.ts'
import { candidates, dishAvailability, generatePlans, totals } from '../src/planner.ts'

const menu = validateCatalogue(JSON.parse(readFileSync(new URL('../public/catalogue.json', import.meta.url), 'utf8')))
const monday = '2026-11-30'

test('AI drafts use eligible meals, stay inside the budget and share only planning inputs', () => {
  const week = newWeek(monday)
  week.settings.budget = 850
  week.transactions = [{ id: 'private-receipt', kind: 'earlier', date: monday, name: 'Earlier spending', amount: 100 }]
  const previous = newWeek(addDays(monday, -7))
  previous.slots[0].meal = candidates(previous, menu, previous.slots[0]).find(meal => meal.id === 'lemak')
  const state = { version: 1 as const, weeks: { [previous.start]: previous }, aiSuggestions: true }
  assert.equal(aiEnabled(state), false)
  assert.equal(aiEnabled({ ...state, aiConsentVersion: 1 }), true)
  const request = aiPlanRequest(week, state, menu, monday)
  assert.equal(request.slots.length, 14)
  assert.equal(request.spent, 100)
  assert.equal(request.recentMeals[0].name, 'Nasi lemak telur')
  assert.doesNotMatch(JSON.stringify(request), /private-receipt|Earlier spending/)
  const draft = readAiDraft({ meals: [{ slot: monday + '/lunch', mealId: 'lemak' }] })
  assert.ok(draft)
  assert.equal(aiPlanOption(week, menu, monday, draft)?.totals.projected, 500)
  assert.equal(aiPlanOption(week, menu, monday, [{ slot: monday + '/dinner', mealId: 'campur' }]), undefined)
  assert.equal(readAiDraft({ meals: [...draft, ...draft] }), undefined)
  week.settings.budget = 499
  assert.equal(aiPlanOption(week, menu, monday, draft), undefined)
})

test('AI pantry recipes respect equipment and share finite stock across the week', () => {
  const week = newWeek(monday)
  week.settings.aiPantry = [{ id: 'maggi', name: 'Maggi', unit: 'packs', quantity: 2 }]
  const recipe = { name: 'Maggi noodles', equipment: ['rice-cooker'] as const, ingredients: { maggi: 1 }, minutes: 10,
    steps: ['Cook the noodles according to the packet directions.'] }
  const draft = readAiDraft({ meals: ['lunch', 'dinner'].map(slot => ({ slot: monday + '/' + slot, recipe })) })
  assert.ok(draft)
  assert.equal(aiPlanOption(week, menu, monday, draft), undefined)
  week.settings.equipment = ['rice-cooker']
  const plan = aiPlanOption(week, menu, monday, draft)
  assert.ok(plan)
  assert.equal(plan.covered, 2)
  assert.equal(plan.totals.projected, 0)
  assert.equal(plan.slots[0].meal?.aiPantry?.[0].quantity, 1)
  week.settings.aiPantry[0].quantity = 1
  assert.equal(aiPlanOption(week, menu, monday, draft), undefined)
  week.settings.aiPantry[0].quantity = 2
  week.slots[2] = { ...week.slots[2], meal: plan.slots[0].meal, completed: true }
  assert.equal(aiPlanOption(week, menu, monday, draft), undefined)
})

test('drinks reserve budget without filling meal slots and logged amounts replace estimates', () => {
  const week = newWeek(monday)
  const drink = menu.beverages?.find(item => item.id === 'teh-ais')
  assert.ok(drink)
  week.settings.budget = 5600
  week.slots[0].beverage = drink
  assert.equal(totals(week, menu, monday).remaining, 220)
  const draft = generatePlans(week, menu, monday)
  assert.equal(draft.required, 14)
  assert.equal(draft.cheapestComplete?.totals.projected, 5820)
  assert.equal(draft.shortfall, 220)
  assert.equal(draft.options[0].covered, 13)
  assert.deepEqual(draft.cheapestComplete?.slots[0].beverage, drink)
  const state = { version: 1 as const, weeks: { [monday]: week } }
  assert.equal(aiPlanRequest(week, state, menu, monday).plannedBeverageCost, 220)

  week.settings.budget = 219
  assert.deepEqual(generatePlans(week, menu, monday).options, [])
  week.transactions.push({ id: 'receipt-drink', date: monday, name: drink.name, kind: 'beverage', amount: 180,
    slotId: monday + '/lunch' })
  assert.equal(totals(week, menu, monday).spent, 180)
  assert.equal(totals(week, menu, monday).remaining, 0)
  assert.equal(totals(week, menu, monday).portionCost, 180)
  assert.equal(aiPlanRequest(week, state, menu, monday).plannedBeverageCost, 0)
  assert.equal(weekNavigation(state.weeks, addDays(monday, 7), addDays(monday, 7)).previous, monday)
})

test('integer sen and Monday–Sunday boundaries use Malaysia time', () => {
  assert.equal(parseMoney('7.1'), 710)
  assert.equal(parseMoney('0'), 0)
  assert.equal(parseMoney('.30'), undefined)
  assert.equal(parseMoney('2.345'), undefined)
  assert.equal(weekStart('2026-12-06'), monday)
  assert.equal(malaysiaToday(new Date('2026-11-29T16:00:00Z')), monday)
})

test('week arrows skip past weeks without a saved budget or logged meal', () => {
  const inherited = newWeek('2026-11-23', { ...newWeek(monday).settings, budget: 5000 })
  inherited.selected = true
  inherited.slots[0].meal = candidates(inherited, menu, inherited.slots[0])[0]
  inherited.transactions.push({ id: 'spend', date: inherited.start, name: 'Earlier spending', kind: 'earlier', amount: 500 })

  const bought = newWeek('2026-11-16')
  bought.transactions.push({ id: 'receipt', date: bought.start, name: 'Nasi lemak', kind: 'meal', amount: 400 })
  const budgeted = newWeek('2026-11-09')
  budgeted.configured = true
  const cooked = newWeek('2026-11-02')
  cooked.settings.equipment = ['rice-cooker']
  cooked.slots[0].meal = candidates(cooked, menu, cooked.slots[0]).find(meal => meal.mode === 'cook')
  cooked.slots[0].completed = true
  const weeks = Object.fromEntries([inherited, bought, budgeted, cooked].map(week => [week.start, week]))

  assert.deepEqual(weekNavigation({}, monday, monday), { previous: undefined, next: '2026-12-07' })
  assert.deepEqual(weekNavigation(weeks, monday, monday), { previous: bought.start, next: '2026-12-07' })
  assert.deepEqual(weekNavigation(weeks, bought.start, monday), { previous: budgeted.start, next: monday })
  assert.deepEqual(weekNavigation(weeks, budgeted.start, monday), { previous: cooked.start, next: bought.start })
  assert.deepEqual(weekNavigation(weeks, cooked.start, monday), { previous: undefined, next: budgeted.start })
  assert.deepEqual(weekNavigation(weeks, '2026-12-07', monday), { previous: monday, next: '2026-12-14' })
})

test('a buy-only student sees affordable distinct options and the exact shortfall', () => {
  const week = newWeek(monday)
  week.settings.budget = 2_800
  const result = generatePlans(week, menu, monday)
  assert.equal(result.required, 14)
  assert.equal(result.cheapestComplete?.totals.projected, 5_600)
  assert.equal(result.shortfall, 2_800)
  assert.deepEqual(result.options[0].slots.filter(slot => slot.meal).map(slot => slot.date),
    Array.from({ length: 7 }, (_, index) => addDays(monday, index)))
  assert.ok(result.options.every(option => option.totals.projected <= 2_800 && option.mode === 'buy'))
  week.settings.budget = 8_000
  const variety = generatePlans(week, menu, monday)
  assert.equal(variety.options.length, 2)
  assert.ok(new Set(variety.options[1].slots.map(slot => slot.meal?.id)).size > 2)
})

test('spent packs carry forward when the student swaps a meal', () => {
  const week = newWeek(monday)
  week.settings.equipment = ['rice-cooker']
  const bowl = candidates(week, menu, week.slots[0]).find(meal => meal.id === 'egg-rice')
  assert.ok(bowl)
  week.slots[0].meal = bowl
  week.slots[1].meal = bowl
  week.slots[2].meal = bowl
  const before = totals(week, menu, monday)
  assert.equal(before.cart.find(line => line.id === 'greens')?.packs, 2)
  assert.equal(before.projected, 1_850)
  assert.equal(before.portionCost, 828)
  week.transactions = [{ id: 'receipt', date: monday, name: 'Groceries', kind: 'groceries', amount: 1_530,
    packs: { rice: 1000, egg: 6, greens: 150 } }]
  week.slots[0].completed = true
  assert.equal(totals(week, menu, monday).projected, 1_850)
  week.slots[2].meal = candidates(week, menu, week.slots[2]).find(meal => meal.id === 'lemak')
  const after = totals(week, menu, monday)
  assert.equal(after.spent, 1_530)
  assert.equal(after.remaining, 400)
  assert.equal(after.projected, 1_930)
  assert.deepEqual(after.cart, [])
})

test('dates, equipment, hidden meals and user price overrides filter candidates', () => {
  const week = newWeek(monday)
  week.settings.equipment = ['fridge', 'microwave']
  week.settings.hidden = ['lemak']
  week.settings.overrides.goreng = 500
  const checked = structuredClone(menu)
  checked.availability.push({ date: monday, checked: monday, status: 'sold-out', dish: 'campur' })
  const lunch = candidates(week, checked, week.slots[0])
  assert.ok(!lunch.some(meal => meal.id === 'campur' || meal.id === 'lemak' || meal.id === 'egg-rice'))
  assert.ok(lunch.some(meal => meal.id === 'micro-rice'))
  assert.ok(lunch.some(meal => meal.id === 'goreng' && meal.price === 500))
  assert.ok(!candidates(week, menu, week.slots[1]).some(meal => meal.id === 'campur'))
})

test('personal meals can use a campus stall schedule or a private shop name', () => {
  const week = newWeek(monday)
  const campus = { id: 'custom-campus', name: 'My nasi ayam', stall: 'gerai', shopName: 'Saved shop name',
    price: 650, slots: ['lunch', 'dinner'] as ('lunch' | 'dinner')[], tags: [] }
  week.settings.custom = [
    campus,
    { ...campus, id: 'custom-other', stall: '', shopName: 'gerai' },
    { ...campus, id: 'custom-legacy', stall: 'Old shop', shopName: undefined },
  ]
  const lunch = candidates(week, menu, week.slots[0])
  assert.match(lunch.find(meal => meal.id === campus.id)?.detail ?? '', /Gerai nasi/)
  const dinner = candidates(week, menu, week.slots[1])
  assert.ok(!dinner.some(meal => meal.id === campus.id))
  assert.equal(dinner.find(meal => meal.id === 'custom-other')?.detail, 'gerai')
  assert.equal(dinner.find(meal => meal.id === 'custom-legacy')?.detail, 'Old shop')
  const withoutStall = { ...menu, stalls: menu.stalls.filter(stall => stall.id !== campus.stall) }
  assert.equal(dishAvailability(campus, withoutStall, monday).shopName, 'Saved shop name')
})

test('a midweek plan preserves completed meals and counts earlier spending', () => {
  const week = newWeek(monday)
  week.settings.budget = 7_000
  const bought = candidates(week, menu, week.slots[0]).find(meal => meal.id === 'lemak')
  week.slots[0] = { ...week.slots[0], meal: bought, completed: true }
  week.transactions = [{ id: 'old', date: monday, name: 'Earlier', kind: 'earlier', amount: 1_000 }]
  const result = generatePlans(week, menu, '2026-12-03')
  assert.equal(result.required, 8)
  assert.equal(result.cheapestComplete?.totals.projected, 4_200)
  assert.equal(result.options[0].slots[0].completed, true)
  assert.equal(result.options[0].totals.spent, 1_000)
})

test('a dated confirmation overrides a stall’s usual closure and exposes its check date', () => {
  const week = newWeek(monday)
  const sundayLunch = week.slots[12]
  const dish = menu.dishes.find(item => item.id === 'campur')
  assert.ok(dish)
  assert.equal(dishAvailability(dish, menu, sundayLunch.date).status, 'closed')
  const checked = structuredClone(menu)
  checked.availability.push({ date: sundayLunch.date, checked: monday, status: 'available', dish: dish.id })
  assert.equal(dishAvailability(dish, checked, sundayLunch.date).checked, monday)
  assert.ok(candidates(week, checked, sundayLunch).some(item => item.id === dish.id))
  assert.ok(!candidates(week, checked, week.slots[13]).some(item => item.id === dish.id))
})

test('catalogue validation rejects unknown ingredients and duplicate status rows', () => {
  const invalid = structuredClone(menu)
  invalid.recipes[0].ingredients.unknown = 1
  assert.throws(() => validateCatalogue(invalid), /Invalid recipe/)
  const update = { date: monday, checked: monday, status: 'available' as const, dish: 'lemak' }
  assert.throws(() => validateCatalogue({ ...menu, availability: [update, update] }), /Invalid availability/)
})

test('nasi campur uses only the menus serving the selected day and mealtime', () => {
  const week = newWeek(monday)
  assert.deepEqual(nasiCampurStalls(menu, week.slots[0]).map(stall => stall.id), ['kolej', 'gerai'])
  assert.deepEqual(nasiCampurStalls(menu, week.slots[1]).map(stall => stall.id), ['kolej'])
  assert.deepEqual(nasiCampurStalls(menu, week.slots[12]).map(stall => stall.id), ['kolej'])
  const oldMenu = structuredClone(menu)
  for (const stall of oldMenu.stalls) delete stall.nasiCampur
  assert.deepEqual(nasiCampurStalls(validateCatalogue(oldMenu), week.slots[0]), [])

  const invalid = structuredClone(menu)
  const items = invalid.stalls[0].nasiCampur!
  items.push({ ...items[0] })
  assert.throws(() => validateCatalogue(invalid), /Invalid nasi campur menu/)
  items.pop()
  items[0].price = 1.5
  assert.throws(() => validateCatalogue(invalid), /Invalid nasi campur menu/)
})

test('nasi campur prices each selected portion and snapshots its menu', () => {
  const [kolej, gerai] = nasiCampurStalls(structuredClone(menu), newWeek(monday).slots[0])
  assert.equal(nasiCampurMeal(kolej, new Map([['nasi-putih', 1]]))?.price, 150)
  assert.equal(nasiCampurMeal(gerai, new Map([['nasi-putih', 1]]))?.price, 120)
  assert.equal(nasiCampurMeal(gerai, new Map([['ayam-goreng', 1]]))?.price, 380)
  const plate = nasiCampurMeal(kolej, new Map([['nasi-putih', 1], ['ayam-goreng', 2], ['sayur-campur', 0]]))
  assert.equal(plate?.price, 950)
  assert.equal(plate?.mode, 'buy')
  kolej.nasiCampur![0].price = 200
  assert.deepEqual(plate?.nasiCampur?.items.map(item => [item.id, item.quantity, item.price]), [
    ['nasi-putih', 1, 150], ['ayam-goreng', 2, 400],
  ])
  assert.equal(nasiCampurMeal(kolej, new Map([['nasi-putih', 0]])), undefined)
  for (const quantity of [-1, 0.5, 10, NaN]) {
    assert.equal(nasiCampurMeal(kolej, new Map([['nasi-putih', quantity]])), undefined)
  }
  assert.equal(nasiCampurMeal(kolej, new Map([['unknown', 1]])), undefined)
})

test('Compare keeps manual plates and includes their costs exactly once', () => {
  const week = newWeek(monday)
  const [kolej, gerai] = nasiCampurStalls(menu, week.slots[0])
  const first = nasiCampurMeal(kolej, new Map([['nasi-putih', 1], ['ayam-goreng', 1]]))
  const second = nasiCampurMeal(gerai, new Map([['ayam-goreng', 1]]))
  assert.ok(first && second)
  week.slots[0].meal = first
  week.slots[2].meal = second
  assert.equal(totals(week, menu, monday).projected, 930)
  for (const [budget, covered, shortfall] of [[6_000, 14, 0], [1_350, 3, 4_380], [900, undefined, 4_830]] as const) {
    week.settings.budget = budget
    const result = generatePlans(week, menu, monday)
    assert.equal(result.cheapestComplete?.totals.projected, 5_730)
    assert.equal(result.options[0]?.covered, covered)
    assert.equal(result.shortfall, shortfall)
    assert.ok(result.cheapestComplete)
    for (const plan of [...result.options, result.cheapestComplete]) {
      assert.deepEqual(plan.slots.filter(slot => slot.meal?.nasiCampur).map(slot => slot.meal), [first, second])
    }
  }

  week.settings.equipment = ['rice-cooker']
  week.settings.budget = 930
  assert.deepEqual(generatePlans(week, menu, monday).options.map(plan => plan.mode), ['buy'])
  week.settings.budget = 10_000
  const options = generatePlans(week, menu, monday).options
  assert.ok(options.find(plan => plan.title === 'Cook remaining meals')?.slots.some(slot => slot.meal?.mode === 'cook'))
  const mixed = options.find(plan => plan.title === 'Mix remaining meals')
  assert.ok(mixed?.slots.some(slot => slot.meal?.mode === 'cook'))
  assert.ok(mixed.slots.some(slot => slot.meal?.mode === 'buy' && !slot.meal.nasiCampur))
})
