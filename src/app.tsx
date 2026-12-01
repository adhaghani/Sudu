import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight, BarChart3, CalendarDays, ChefHat, ChevronLeft, ChevronRight, Info, LoaderCircle,
  NotebookPen, Plus, Settings2, ShoppingBasket, Wallet, WifiOff,
} from 'lucide-react'
import {
  addDays, formatDate, malaysiaToday, money, newWeek, priorities, slotId, weekDays, weekNavigation, weekStart,
  type Beverage, type Catalogue, type Dish, type Meal, type PlanSlot, type Priority, type State, type Transaction, type Week,
} from './model.ts'
import { candidates, generatePlans, plannedBeverageCost, totals, type PlanOption, type PlanResult, type Totals } from './planner.ts'
import { fetchCatalogue, savedCatalogue } from './offline-catalogue.ts'
import { aiEditable, aiEnabled, aiPlanId, aiPlanOption } from './ai-planner.ts'
import { fetchWeeklyDraft } from './ai-suggestions.ts'
import { nasiCampurStalls } from './nasi-campur.ts'
import { readState, updateState } from './storage.ts'
import { AmountForm, BeverageForm, CatalogueList, CustomMealForm, GroceryForm, MealPicker, NasiCampurForm, SettingsForm, toggle } from './forms.tsx'
import { BeverageRow, Dialog, MealPhoto, MealRow, Spoon, weekRange } from './ui.tsx'

type View = 'week' | 'compare' | 'shopping'
type Overlay =
  | { type: 'settings' | 'catalogue' | 'groceries' | 'earlier' }
  | { type: 'swap' | 'plate' | 'log' | 'recipe' | 'beverage' | 'log-beverage'; key: string }
  | { type: 'add'; key?: string }
  | { type: 'price'; dish: Dish }

const navigation = [
  { id: 'week', label: 'Week', icon: CalendarDays },
  { id: 'compare', label: 'Compare', icon: BarChart3 },
  { id: 'shopping', label: 'Shopping', icon: ShoppingBasket },
] as const

function usePlans(week: Week, catalogue: Catalogue | null, today: string, enabled: boolean) {
  const [value, setValue] = useState<{ week: Week; catalogue: Catalogue; result?: PlanResult; error?: string }>()
  useEffect(() => {
    if (!enabled || !catalogue) return
    let alive = true
    let worker: Worker | undefined
    const fallback = () => {
      if (!alive) return
      try { setValue({ week, catalogue, result: generatePlans(week, catalogue, today) }) }
      catch { setValue({ week, catalogue, error: 'Sudu could not compare these plans. Try again.' }) }
    }
    try {
      worker = new Worker(new URL('./planner.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<{ result?: PlanResult; error?: string }>) => {
        if (alive) setValue({ week, catalogue, result: data.result, error: data.error })
      }
      worker.onerror = fallback
      worker.postMessage({ id: 1, week, catalogue, today })
    } catch {
      const timeout = setTimeout(fallback, 0)
      return () => { alive = false; clearTimeout(timeout) }
    }
    return () => { alive = false; worker?.terminate() }
  }, [week, catalogue, today, enabled])
  return value?.week === week && value.catalogue === catalogue ? value : undefined
}

function Budget({ summary, limit, planned, configured }: { summary: Totals; limit: number; planned: boolean; configured: boolean }) {
  const spent = limit ? Math.min(100, Math.round(summary.spent * 100 / limit)) : summary.spent ? 100 : 0
  const projected = limit ? Math.max(spent, Math.min(100, Math.round(summary.projected * 100 / limit))) : 0
  const gap = limit - summary.projected
  return <section className="budget" aria-label="Weekly budget">
    <dl className="budget-totals">
      <div><dt>Budget</dt><dd>{money(limit)}</dd></div>
      <div><dt>Spent</dt><dd>{money(summary.spent)}</dd></div>
      <div><dt>Still needed</dt><dd>{planned ? money(summary.remaining) : '—'}</dd></div>
    </dl>
    {planned && configured && <div className="budget-foot">
      <div className="budget-progress" aria-hidden="true">
        <span className="projected" style={{ width: projected + '%' }} />
        <span className="spent" style={{ width: spent + '%' }} />
      </div>
      <span>{gap >= 0 ? money(gap) + ' left after plan' : money(-gap) + ' over budget'}</span>
    </div>}
  </section>
}

function PlanChoice({ plan, active, onPick, today }: { plan: PlanOption; active: boolean; onPick: () => void; today: string }) {
  const meals = plan.slots.filter(slot => slot.date >= today && !slot.completed && !slot.skipped && slot.meal)
    .map(slot => slot.meal as Meal)
  const cooked = meals.filter(meal => meal.mode === 'cook').length
  const bought = meals.length - cooked
  const breakdown = [bought ? bought + ' bought' : '', cooked ? cooked + ' cooked' : ''].filter(Boolean).join(' · ')
  const photos = [...new Map(meals.filter(meal => meal.photo).map(meal => [meal.photo, meal])).values()].slice(0, 2)
  return <label className={'plan-choice' + (active ? ' plan-active' : '')}>
    <input type="radio" name="chosen-plan" value={plan.id} checked={active} onChange={onPick} />
    <span className="choice-heading"><strong>{plan.title}</strong>
      <span>{money(plan.totals.projected)}</span></span>
    {active && photos.length > 0 && <div className="choice-photos">
      {photos.map(meal => <MealPhoto meal={meal} key={meal.photo} />)}
    </div>}
    <span className="choice-meta">{breakdown || 'No meals this plan can cover'}
      {plan.covered < plan.required && ' · ' + plan.covered + ' of ' + plan.required + ' meals'}</span>
    {active && <span className="choice-meta">Estimated value of portions {money(plan.totals.portionCost)}</span>}
  </label>
}

export function App() {
  const today = malaysiaToday()
  const current = weekStart(today)
  const [start, setStart] = useState(current)
  const past = start < current
  const [date, setDate] = useState(today)
  const [state, setState] = useState<State>({ version: 1, weeks: {} })
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null)
  const [booted, setBooted] = useState(false)
  const [bootError, setBootError] = useState('')
  const [offline, setOffline] = useState(!navigator.onLine)
  const [catalogueStale, setCatalogueStale] = useState(false)
  const [activeView, setView] = useState<View>('week')
  const [activeOverlay, setOverlay] = useState<Overlay | null>(null)
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [chosen, setChosen] = useState('')
  const [planAttempt, setPlanAttempt] = useState(0)
  const [aiStatus, setAiStatus] = useState<{ start: string; pending?: boolean; error?: string }>()
  const aiAttempted = useRef(new Set<string>())
  const saveLock = useRef(false)
  const view = past && activeView === 'compare' ? 'week' : activeView
  const overlay = past && activeOverlay?.type !== 'recipe' ? null : activeOverlay
  const previous = state.weeks[addDays(start, -7)]?.settings
  const week = useMemo(() => state.weeks[start] ?? newWeek(start, previous), [state, start, previous])
  const hasSettings = week.configured
  const plannerInput = useMemo(() => ({ ...week }), [week, planAttempt])
  const comparison = usePlans(plannerInput, catalogue, today, view === 'compare' && hasSettings)
  const summary = catalogue ? totals(week, catalogue, today) : undefined
  const showAi = aiEnabled(state) && start === current && hasSettings
  const baseline = comparison?.result?.options[0]
  const aiChoice = useMemo(() => showAi && catalogue ? aiPlanOption(week, catalogue, today) : undefined,
    [showAi, catalogue, week, today])

  const loadAi = useCallback(() => {
    if (!catalogue) return
    aiAttempted.current.add(start)
    setAiStatus({ start, pending: true })
    void fetchWeeklyDraft(start, catalogue, baseline).then(result => {
      setState(result.state)
      setAiStatus({ start, error: result.error })
      if (aiEnabled(result.state) && result.state.weeks[start]?.aiDraft) setNotice('AI weekly plan is ready.')
    }).catch(() => setAiStatus({ start, error: 'Sudu could not save an AI draft on this device.' }))
  }, [catalogue, start, baseline])

  useEffect(() => {
    if (booted && showAi && view === 'compare' && !offline && !week.aiDraft && comparison?.result &&
        !aiAttempted.current.has(start) && week.slots.some(slot => aiEditable(slot, today))) loadAi()
  }, [booted, showAi, view, offline, week, comparison, start, today, loadAi])

  useEffect(() => {
    let alive = true
    let loaded = false
    let refreshRequest: AbortController | undefined
    async function load() {
      refreshRequest?.abort()
      const request = new AbortController()
      refreshRequest = request
      const { signal } = request
      if (!loaded) {
        const saved = await savedCatalogue()
        if (signal.aborted) return
        if (saved) {
          loaded = true
          setCatalogue(saved)
        }
      }
      if (!navigator.onLine && loaded) return
      try {
        const menu = await fetchCatalogue(signal, !navigator.onLine)
        if (signal.aborted) return
        loaded = true
        setCatalogue(menu)
        setCatalogueStale(false)
      } catch {
        if (signal.aborted) return
        if (!loaded) {
          const bundled = await fetchCatalogue(signal, true).catch(() => undefined)
          if (signal.aborted) return
          if (bundled) {
            loaded = true
            setCatalogue(bundled)
          }
        }
        if (loaded) setCatalogueStale(true)
        else setBootError('Connect to the internet to download Sudu’s meal catalogue.')
      }
    }
    void load()
    void readState().then(data => { if (alive) setState(data) })
      .catch(() => { if (alive) setNotice('Your saved plan couldn’t be opened. Check browser storage settings.') })
      .finally(() => { if (alive) setBooted(true) })
    const status = () => { setOffline(!navigator.onLine); void load() }
    window.addEventListener('online', status)
    window.addEventListener('offline', status)
    const refresh = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void load()
    }
    document.addEventListener('visibilitychange', refresh)
    return () => {
      alive = false
      refreshRequest?.abort()
      window.removeEventListener('online', status)
      window.removeEventListener('offline', status)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  useEffect(() => {
    if (!notice || overlay) return
    const timer = setTimeout(() => setNotice(''), 3900)
    return () => clearTimeout(timer)
  }, [notice, overlay])

  function navigate(next: View) {
    setView(next)
    setChosen('')
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function moveWeek(next?: string) {
    if (!next) return
    setStart(next)
    setDate(next === current ? today : next)
    setOverlay(null)
    setChosen('')
  }

  async function commit(change: (item: Week) => Week, message = '', aiSuggestions?: boolean) {
    if (start < weekStart(malaysiaToday())) {
      setOverlay(null)
      setNotice('Past weeks are read-only.')
      return false
    }
    if (saveLock.current) return false
    saveLock.current = true
    setSaving(true)
    try {
      const next = await updateState(saved => {
        const item = saved.weeks[start] ?? newWeek(start, previous)
        return { ...saved, ...(aiSuggestions === undefined ? {} : { aiSuggestions, aiConsentVersion: 1 as const }),
          weeks: { ...saved.weeks, [start]: change(item) } }
      })
      setState(next)
      if (message) setNotice(message)
      return true
    } catch {
      setNotice('Sudu couldn’t save the change. Allow site storage and try again.')
      return false
    } finally {
      saveLock.current = false
      setSaving(false)
    }
  }

  async function saveAndClose(change: (item: Week) => Week, message: string) {
    if (await commit(change, message)) setOverlay(null)
  }

  async function usePlan(plan: PlanOption) {
    let applied = false
    if (await commit(item => {
      const date = malaysiaToday()
      const selectedPlan = plan.id === aiPlanId ? catalogue && aiPlanOption(item, catalogue, date) : plan
      if (!selectedPlan) return item
      const source = new Map(selectedPlan.slots.map(slot => [slotId(slot), slot]))
      applied = true
      return { ...item, selected: true, slots: item.slots.map(slot => {
        const suggestion = source.get(slotId(slot))
        if (slot.completed || slot.date < date || slot.skipped || slot.meal?.nasiCampur || suggestion?.meal?.nasiCampur) return slot
        return suggestion ? { ...suggestion, beverage: slot.beverage } : slot
      }) }
    })) {
      setNotice(applied ? 'Plan saved.' : 'The AI draft no longer fits this week. Choose another plan.')
      if (applied) navigate('week')
    }
  }

  function swap(key: string, meal: Meal) {
    void saveAndClose(item => ({
      ...item, selected: true, slots: item.slots.map(slot =>
        slotId(slot) === key && !slot.completed && slot.date >= malaysiaToday() ? { ...slot, meal, skipped: false } : slot),
    }), 'Meal updated.')
  }

  function logMeal(key: string, amount?: number) {
    const id = crypto.randomUUID()
    void saveAndClose(item => {
      const target = item.slots.find(slot => slotId(slot) === key)
      if (!target?.meal || target.completed || target.date > today) return item
      const transactions = amount === undefined ? item.transactions : [...item.transactions,
        { id, date: target.date, name: target.meal.name, kind: 'meal' as const, amount, slotId: key }]
      return { ...item, transactions, slots: item.slots.map(slot =>
        slotId(slot) === key ? { ...slot, completed: true } : slot) }
    }, 'Meal logged.')
  }

  function saveBeverage(key: string, beverage?: Beverage) {
    void saveAndClose(item => {
      if (item.transactions.some(transaction => transaction.kind === 'beverage' && transaction.slotId === key)) return item
      const date = malaysiaToday()
      return { ...item, slots: item.slots.map(slot =>
        slotId(slot) === key && slot.date >= date ? { ...slot, beverage } : slot) }
    }, beverage ? 'Drink saved.' : 'Drink removed.')
  }

  function logBeverage(key: string, beverageId: string, amount: number) {
    const id = crypto.randomUUID()
    void saveAndClose(item => {
      const slot = item.slots.find(candidate => slotId(candidate) === key)
      if (!slot?.beverage || slot.beverage.id !== beverageId || slot.date > malaysiaToday() ||
          item.transactions.some(transaction => transaction.kind === 'beverage' && transaction.slotId === key)) return item
      return { ...item, transactions: [...item.transactions, {
        id, date: slot.date, name: slot.beverage.name, kind: 'beverage', amount, slotId: key,
      }] }
    }, 'Drink logged.')
  }

  function logPurchase(transaction: Omit<Transaction, 'id' | 'date'>) {
    const record = { ...transaction, id: crypto.randomUUID(), date: today }
    void saveAndClose(item => ({ ...item, transactions: [...item.transactions, record] }), 'Spending saved.')
  }

  function updatePriority(priority: Priority) {
    setChosen('')
    void commit(item => ({ ...item, settings: { ...item.settings, priority } }))
  }

  function returnToMeals(key?: string) {
    setOverlay(key ? { type: 'swap', key } : { type: 'catalogue' })
  }

  function addMeal(dish: Dish, key?: string) {
    void (async () => {
      if (await commit(item => ({ ...item, settings: { ...item.settings, custom: [...item.settings.custom, dish] } }), 'Meal added.')) {
        returnToMeals(key)
      }
    })()
  }

  if (!catalogue || !booted || !summary) return <main className="boot">
    <div className="wordmark"><Spoon />sudu.</div>
    <p>{bootError || 'Opening your meal plan…'}</p>
    {bootError && <button className="button button-primary" onClick={() => window.location.reload()}>Try again</button>}
  </main>

  const heading = past ? 'Past week' : start === current ? 'This week' : start === addDays(current, 7) ? 'Next week' : 'Week plan'
  const weekLinks = weekNavigation(state.weeks, start, current)
  const shownDays = weekDays.map(offset => addDays(start, offset))
  const forDay = week.slots.filter(slot => slot.date === date)
  const segment = comparison?.result
  const options = aiChoice ? [aiChoice, ...(segment?.options ?? [])] : segment?.options ?? []
  const selected = options.find(option => option.id === chosen) ?? options[0]
  const currentAiStatus = showAi && aiStatus?.start === start ? aiStatus : undefined
  const hasPlanCosts = week.selected || week.slots.some(slot => slot.beverage)
  const drinkCost = plannedBeverageCost(week, today)
  const swappable = overlay && 'key' in overlay && overlay.key
    ? week.slots.find(slot => slotId(slot) === overlay.key) : undefined
  const selectedBeverage = swappable?.beverage
  const plateStalls = swappable ? nasiCampurStalls(catalogue, swappable) : []
  const editingPlate = plateStalls.some(stall => stall.id === swappable?.meal?.nasiCampur?.stallId)
  const onClose = () => setOverlay(null)
  const compare = () => hasSettings ? navigate('compare') : setOverlay({ type: 'settings' })

  return <div className="app-shell">
    <header className="app-header">
      <button type="button" className="wordmark" aria-label="Sudu week" onClick={() => navigate('week')}><Spoon />sudu.</button>
      {!past && <button type="button" className="icon-button settings-button" aria-label="Plan settings" onClick={() => setOverlay({ type: 'settings' })}>
        <Settings2 size={21} />
      </button>}
    </header>
    <main className="app-main" id="main">
      {offline && <p className="connection-note"><WifiOff size={15} /> Offline · plans and logs are saved on this device</p>}
      {!offline && catalogueStale && <p className="connection-note"><Info size={15} /> Using the last available catalogue</p>}
      {aiEnabled(state) && aiStatus?.pending && <p className="connection-note ai-progress" role="status">
        <LoaderCircle className="ai-spinner" size={17} aria-hidden="true" />
        <span><strong>AI is preparing your weekly plan</strong><small>You can keep using Sudu while it works.</small></span>
      </p>}
      {view === 'week' && <div className="view">
        <div className="page-title week-title">
          <div><h1>{heading}</h1><p>{weekRange(start, addDays(start, 6))}</p></div>
          <div className="week-arrows">
            <button className="icon-button" aria-label="Previous week" disabled={!weekLinks.previous} onClick={() => moveWeek(weekLinks.previous)}><ChevronLeft size={19} /></button>
            <button className="icon-button" aria-label="Next week" onClick={() => moveWeek(weekLinks.next)}><ChevronRight size={19} /></button>
          </div>
        </div>
        <Budget summary={summary} limit={week.settings.budget} planned={hasPlanCosts} configured={hasSettings} />
        <div className="week-days" aria-label="Days in your plan">
          {shownDays.map(day => <button key={day} type="button" aria-pressed={day === date}
            onClick={() => setDate(day)} aria-label={formatDate(day, { weekday: 'long', month: 'long', day: 'numeric' })}>
            <strong>{formatDate(day, { weekday: 'short' })}</strong>
            <span>{formatDate(day, { day: 'numeric' })}</span>
          </button>)}
        </div>
        {!past && (!week.selected || !hasSettings) && <section className="welcome">
          <img src="./meals/campur.webp" alt="" className="welcome-photo" />
          <div className="welcome-copy"><h2>Make a meal plan</h2>
            <p>Pick a budget and see which lunches and dinners you can cook or buy.</p>
            <button className="button button-primary" onClick={compare}>
              {hasSettings ? 'Compare plans' : 'Set your budget'} <ArrowRight size={17} />
            </button></div>
        </section>}
        <section className="day-plan" aria-labelledby="day-title">
          <div className="section-head">
            <h2 id="day-title">{formatDate(date, { weekday: 'long', day: 'numeric', month: 'short' })}</h2>
            {date === today && <span className="day-note">Today</span>}
          </div>
          {forDay.map(slot => {
            const key = slotId(slot)
            const recorded = week.transactions.find(transaction => transaction.kind === 'meal' && transaction.slotId === key)
            const drinkReceipt = week.transactions.find(transaction => transaction.kind === 'beverage' && transaction.slotId === key)
            const soldOut = !past && !slot.completed && catalogue.availability.some(entry =>
              entry.date === slot.date && entry.dish === slot.meal?.id && entry.status !== 'available')
            return <div key={key}>
              <MealRow slot={slot.slot} meal={slot.meal} done={Boolean(slot.completed)} elapsed={slot.date < today} canLog={!past && slot.date <= today}
                logged={recorded?.amount} onSwap={() => setOverlay({ type: 'swap', key })}
                onLog={() => setOverlay({ type: 'log', key })} onRecipe={() => setOverlay({ type: 'recipe', key })}>
                <BeverageRow slot={slot.slot} beverage={slot.beverage} logged={drinkReceipt?.amount}
                  canEdit={!past && slot.date >= today && !drinkReceipt} canLog={!past && slot.date <= today && !drinkReceipt}
                  onEdit={() => setOverlay({ type: 'beverage', key })} onLog={() => setOverlay({ type: 'log-beverage', key })} />
              </MealRow>
              {soldOut && <p className="form-error meal-alert">This dish is unavailable. Swap it to update your plan.</p>}
            </div>
          })}
        </section>
        <div className="catalogue-footer">
          <span>{catalogue.sample ? 'Sample prices for the pilot' : catalogue.area}</span>
          {!past && <button type="button" className="text-button" onClick={() => setOverlay({ type: 'catalogue' })}>Browse menus <ArrowRight size={15} /></button>}
        </div>
      </div>}
      {view === 'compare' && <div className="view">
        <div className="page-title"><h1>Cook or buy?</h1><p>Compare plans for {weekRange(start, addDays(start, 6))}.</p></div>
        {!hasSettings ? <div className="empty-state"><Wallet size={25} /><h2>Start with your budget</h2>
          <p>Set how much cash you have and the equipment you can use.</p>
          <button className="button button-primary" onClick={() => setOverlay({ type: 'settings' })}>Set your budget</button>
        </div> : <>
          <div className="priority-switch" role="group" aria-label="Plan priority">
            {priorities.map(item => <button key={item.id} type="button"
              aria-pressed={week.settings.priority === item.id} disabled={saving} onClick={() => updatePriority(item.id)}>
              {item.name}</button>)}
          </div>
          {drinkCost > 0 && <p className="subtle compare-drinks">Plans include {money(drinkCost)} for drinks.</p>}
          {!comparison && <p className="loading-text" role="status">Comparing your weekly plans…</p>}
          {comparison?.error && <div className="callout" role="alert">{comparison.error}
            <button type="button" className="text-button" onClick={() => setPlanAttempt(attempt => attempt + 1)}>Try again</button>
          </div>}
          {segment?.shortfall ? <div className="callout"><Info size={19} /><div>
            <strong>{money(segment.shortfall)} more covers every remaining meal</strong>
            <p>Cheapest complete plan {money(segment.cheapestComplete?.totals.projected ?? 0)}.</p>
            {segment.cheapestComplete && <button className="text-button" disabled={saving}
              onClick={() => { if (segment.cheapestComplete) void usePlan(segment.cheapestComplete) }}>Use complete plan</button>}
          </div></div> : null}
          {segment && segment.required > 0 && !segment.cheapestComplete && <p className="callout">
            Some meal slots have no eligible options. Add a usual meal or review availability.</p>}
          {segment && !segment.required && <p className="callout">There are no remaining meal slots in this week.</p>}
          {currentAiStatus?.error && !aiChoice && <p className="callout" role="status">
            {currentAiStatus.error}
            {!offline && <button className="text-button" type="button" onClick={loadAi}>Retry AI</button>}
          </p>}
          {showAi && week.aiDraft && !aiChoice && segment?.required ?
            <p className="callout">Your AI draft no longer fits this week. Choose another plan below.</p> : null}
          <div className="plan-list">
            {options.map(plan => <PlanChoice plan={plan} active={selected?.id === plan.id} key={plan.id} today={today}
              onPick={() => setChosen(plan.id)} />)}
          </div>
          {selected && <button className="button button-primary button-wide use-plan" disabled={saving}
            onClick={() => void usePlan(selected)}>Use this plan <ArrowRight size={18} /></button>}
          <div className="catalogue-footer">
            <span>{catalogue.sample ? 'Based on sample prices' : 'Availability can change'}</span>
            <button type="button" className="text-button" onClick={() => setOverlay({ type: 'catalogue' })}>Browse menus</button>
          </div>
        </>}
      </div>}
      {view === 'shopping' && <div className="view">
        <div className="page-title"><h1>Shopping</h1><p>{weekRange(start, addDays(start, 6))}</p></div>
        <Budget summary={summary} limit={week.settings.budget} planned={hasPlanCosts} configured={hasSettings} />
        {!past && <section className="ledger-section"><div className="section-head"><h2>Groceries to buy</h2></div>
          {summary.cart.length > 0 ? <>
            <ul className="ledger-list">
              {summary.cart.map(line => {
                const item = catalogue.ingredients.find(ingredient => ingredient.id === line.id)
                return <li key={line.id}><span><strong>{item?.name}</strong>
                  <small>{line.packs} {line.packs === 1 ? 'pack' : 'packs'} · {item?.pack} {item?.unit} each</small>
                </span><b>{money(line.cost)}</b></li>
              })}
            </ul>
          </> : <p className="ledger-empty">{week.selected ? 'Your current plan needs no extra grocery packs.' : 'Groceries appear here when you save a plan with cooked meals.'}</p>}
          <button className="button button-primary button-wide" onClick={() => setOverlay({ type: 'groceries' })}>
            <ShoppingBasket size={19} /> Log groceries</button>
        </section>}
        <section className="ledger-section"><div className="section-head"><h2>Spending</h2>
          {!past && <button className="text-button" onClick={() => setOverlay({ type: 'earlier' })}><Plus size={17} /> Add earlier spend</button>}</div>
          {week.transactions.length ? <ul className="ledger-list">
            {[...week.transactions].reverse().map(item => <li key={item.id}>
              <span><strong>{item.name}</strong><small>{formatDate(item.date, { day: 'numeric', month: 'short' })}</small>
                {item.groceryItems?.length ? <small className="receipt-items">{item.groceryItems.join(' · ')}</small> : null}
              </span>
              <b>{money(item.amount)}</b></li>)}
          </ul> : <p className="ledger-empty">{past ? 'No spending logged for this week.' : 'Logged groceries, meals and drinks will appear here.'}</p>}
        </section>
      </div>}
    </main>
    <nav className="app-nav" aria-label="Main navigation">
      {navigation.map(item => <button type="button" key={item.id} aria-current={view === item.id ? 'page' : undefined}
        disabled={past && item.id === 'compare'} onClick={() => navigate(item.id)}><item.icon size={22} strokeWidth={2} /><span>{item.label}</span></button>)}
    </nav>
    {notice && !overlay && <div className="toast" role="status">{notice}</div>}
    {overlay && <Dialog key={overlay.type} onClose={onClose}
      title={overlay.type === 'settings' ? 'Plan settings' : overlay.type === 'catalogue' ? 'Menus' :
        overlay.type === 'swap' ? 'Choose a meal' : overlay.type === 'log' ? 'Log meal' :
        overlay.type === 'beverage' ? 'Choose a drink' : overlay.type === 'log-beverage' ? 'Log drink' :
        overlay.type === 'plate' ? (editingPlate ? 'Edit nasi campur' : 'Build nasi campur') :
        overlay.type === 'recipe' ? swappable?.meal?.name ?? 'Recipe' : overlay.type === 'add' ? 'Add a usual meal' :
        overlay.type === 'price' ? 'Set your price' : overlay.type === 'groceries' ? 'Log groceries' : 'Log earlier spending'}>
      {notice.startsWith('Sudu couldn’t save') && <p className="form-error" role="alert">{notice}</p>}
      {overlay.type === 'settings' && <SettingsForm settings={week.settings} aiSuggestions={aiEnabled(state)}
        catalogue={catalogue} saving={saving}
        onMeals={() => setOverlay({ type: 'catalogue' })} onEarlier={() => setOverlay({ type: 'earlier' })}
        onSave={(settings, aiSuggestions) => { void (async () => {
          if (await commit(item => ({ ...item, settings, configured: true }), 'Settings saved.', aiSuggestions)) {
            setOverlay(null)
            if (!week.selected) navigate('compare')
          }
        })() }} />}
      {overlay.type === 'catalogue' && <CatalogueList catalogue={catalogue} settings={week.settings} date={date}
        onAdd={() => setOverlay({ type: 'add' })} onPrice={dish => setOverlay({ type: 'price', dish })}
        onFavourite={id => void commit(item => ({ ...item, settings: {
          ...item.settings, favourites: toggle(item.settings.favourites, id),
        } }))}
        onHide={id => void commit(item => ({ ...item, settings: { ...item.settings, hidden: toggle(item.settings.hidden, id) } }))} />}
      {overlay.type === 'swap' && swappable && <MealPicker choices={candidates(week, catalogue, swappable)}
        onPick={meal => swap(overlay.key, meal)} onAdd={() => setOverlay({ type: 'add', key: overlay.key })}
        editingPlate={editingPlate} onBuild={plateStalls.length ? () => setOverlay({ type: 'plate', key: overlay.key }) : undefined} />}
      {overlay.type === 'plate' && swappable && <NasiCampurForm stalls={plateStalls} initial={swappable.meal?.nasiCampur}
        sample={catalogue.sample} saving={saving} onSave={meal => swap(overlay.key, meal)}
        onBack={() => setOverlay({ type: 'swap', key: overlay.key })} />}
      {overlay.type === 'beverage' && swappable && <BeverageForm options={catalogue.beverages ?? []}
        selected={swappable.beverage} sample={catalogue.sample} saving={saving} onSave={drink => saveBeverage(overlay.key, drink)} />}
      {overlay.type === 'log-beverage' && selectedBeverage && <AmountForm id="drink-actual"
        label={'What did you pay for ' + selectedBeverage.name + '?'} initial={selectedBeverage.price} saving={saving}
        onSave={amount => logBeverage(overlay.key, selectedBeverage.id, amount)} />}
      {overlay.type === 'recipe' && swappable?.meal && <div className="recipe">
        <p className="subtle"><ChefHat size={16} /> {swappable.meal.detail}</p>
        <h3>Ingredients for one serving</h3>
        <ul>{Object.entries(swappable.meal.ingredients ?? {}).map(([id, quantity]) => {
          const item = catalogue.ingredients.find(ingredient => ingredient.id === id)
          return <li key={id}>{item?.name ?? id} · {quantity} {item?.unit}</li>
        })}{swappable.meal.aiPantry?.map(item => <li key={item.id}>
          {item.name} · {item.quantity} {item.unit === 'packs' && item.quantity === 1 ? 'pack' : item.unit}
        </li>)}</ul>
        <h3>Method</h3><ol>{swappable.meal.steps?.map(step => <li key={step}>{step}</li>)}</ol>
      </div>}
      {overlay.type === 'log' && swappable?.meal && (swappable.meal.mode === 'buy'
        ? <AmountForm id="meal-actual" label="What did you pay?" initial={swappable.meal.price} saving={saving}
          onSave={amount => logMeal(overlay.key, amount)} />
        : <div className="form-stack"><p>Mark {swappable.meal.name} as cooked. Add any grocery receipt in Shopping.</p>
          <button className="button button-primary button-wide" disabled={saving}
            onClick={() => logMeal(overlay.key)}><ChefHat size={18} /> Mark cooked</button></div>)}
      {overlay.type === 'groceries' && <GroceryForm catalogue={catalogue} saving={saving}
        onSave={receipt => logPurchase({ kind: 'groceries', name: 'Groceries', ...receipt })} />}
      {overlay.type === 'earlier' && <AmountForm id="earlier-paid" label="Food spending earlier this week" saving={saving}
        onSave={amount => logPurchase({ kind: 'earlier', name: 'Earlier food spending', amount })} />}
      {overlay.type === 'add' && <CustomMealForm stalls={catalogue.stalls} forSlot={swappable} saving={saving}
        onBack={() => returnToMeals(overlay.key)} onSave={dish => addMeal(dish, overlay.key)} />}
      {overlay.type === 'price' && <AmountForm id="your-price" label={overlay.dish.name} saving={saving}
        initial={week.settings.overrides[overlay.dish.id] ?? overlay.dish.price}
        onSave={price => {
          const id = overlay.dish.id
          void saveAndClose(item => ({ ...item, settings: {
            ...item.settings, overrides: { ...item.settings.overrides, [id]: price },
          }, slots: item.slots.map(slot => !slot.completed && slot.date >= today && slot.meal?.id === id
            ? { ...slot, meal: { ...slot.meal, price } } : slot) }), 'Price updated for your plan.')
        }} />}
    </Dialog>}
  </div>
}
