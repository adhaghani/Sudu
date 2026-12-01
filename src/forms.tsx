import { useState, type FormEvent } from 'react'
import { ArrowRight, Check, ChevronDown, Eye, EyeOff, Heart, Plus, X } from 'lucide-react'
import { dayOfWeek, equipment, formatDate, inputMoney, money, pantryUnits, parseMoney, priorities, slotNames, tags,
  type Beverage, type Catalogue, type Dish, type Meal, type PantryItem, type Settings, type Slot, type Stall, type Tag, type Transaction } from './model.ts'
import { maxPortions, nasiCampurMeal } from './nasi-campur.ts'
import { dishAvailability } from './planner.ts'
import { MealPhoto, MoneyField, starterAmount } from './ui.tsx'

export function toggle<T>(items: T[], value: T): T[] {
  return items.includes(value) ? items.filter(item => item !== value) : [...items, value]
}

export function SettingsForm({ settings, aiSuggestions, catalogue, saving, onSave, onMeals, onEarlier }: {
  settings: Settings; aiSuggestions: boolean; catalogue: Catalogue; saving: boolean;
  onSave: (settings: Settings, aiSuggestions: boolean) => void; onMeals: () => void; onEarlier: () => void;
}) {
  const [draft, setDraft] = useState(settings)
  const [useAiSuggestions, setUseAiSuggestions] = useState(aiSuggestions)
  const [amount, setAmount] = useState(starterAmount(settings.budget))
  const [error, setError] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const budget = parseMoney(amount)
    if (budget === undefined) return setError('Enter a budget like 50.00.')
    const aiPantry = useAiSuggestions ? draft.aiPantry ?? [] : settings.aiPantry
    if (aiPantry?.some(item => !item.name.trim() || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 999_999)) {
      return setError('Enter a name and a positive whole amount for each pantry item.')
    }
    onSave({ ...draft, budget, aiPantry: aiPantry?.map(item => ({ ...item, name: item.name.trim() })) }, useAiSuggestions)
  }
  return <form className="form-stack" onSubmit={submit}>
    <MoneyField id="budget" label="Weekly food budget" amount={amount} onChange={setAmount} />
    <fieldset>
      <legend>What can you use for cooking?</legend>
      <div className="checks">
        <button className="option-chip" type="button" aria-pressed={!draft.equipment.length}
          onClick={() => setDraft({ ...draft, equipment: [] })}>None</button>
        {equipment.map(item => <button className="option-chip" key={item.id} type="button"
          aria-pressed={draft.equipment.includes(item.id)}
          onClick={() => setDraft({ ...draft, equipment: toggle(draft.equipment, item.id) })}>{item.name}</button>)}
      </div>
    </fieldset>
    <label className="field">What matters most?
      <select value={draft.priority} onChange={event => setDraft({ ...draft, priority: event.target.value as Settings['priority'] })}>
        {priorities.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    <fieldset>
      <legend>Prefer meals with</legend>
      <div className="checks">
        {tags.map(tag => <button className="option-chip" key={tag.id} type="button" aria-pressed={draft.tags.includes(tag.id)}
          onClick={() => setDraft({ ...draft, tags: toggle(draft.tags, tag.id) })}>{tag.name}</button>)}
      </div>
    </fieldset>
    <details>
      <summary>Ingredients you already have</summary>
      <p className="subtle">Select ingredients you have enough of for this week.</p>
      <div className="checks">
        {catalogue.ingredients.map(item => <button className="option-chip" key={item.id} type="button"
          aria-pressed={draft.pantry.includes(item.id)}
          onClick={() => setDraft({ ...draft, pantry: toggle(draft.pantry, item.id) })}>{item.name}</button>)}
      </div>
    </details>
    <div>
      <label className="settings-opt-in">
        <input type="checkbox" checked={useAiSuggestions} aria-describedby="ai-suggestions-note"
          onChange={event => setUseAiSuggestions(event.target.checked)} />
        Use AI meal suggestions
      </label>
      <p className="subtle" id="ai-suggestions-note">When you open Compare, Sudu can share your budget, preferences, equipment, pantry and last week’s meals with the configured AI provider. You can review one draft per week.</p>
    </div>
    {useAiSuggestions && <AiPantryFields items={draft.aiPantry ?? []}
      onChange={aiPantry => setDraft({ ...draft, aiPantry })} />}
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary button-wide" disabled={saving}>Save settings <ArrowRight size={18} /></button>
    <div className="form-links">
      <button type="button" className="text-button" onClick={onMeals}>Browse menus</button>
      <button type="button" className="text-button" onClick={onEarlier}>Log earlier spending</button>
    </div>
  </form>
}

function AiPantryFields({ items, onChange }: { items: PantryItem[]; onChange: (items: PantryItem[]) => void }) {
  function update(id: string, change: Partial<PantryItem>) {
    onChange(items.map(item => item.id === id ? { ...item, ...change } : item))
  }
  return <fieldset className="ai-pantry">
    <legend>Your own ingredients for this week</legend>
    {items.map((item, index) => <div className="grocery-item-name" key={item.id}>
      <div className="field">
        <input aria-label={'Pantry item ' + (index + 1)} placeholder="Example: Maggi" maxLength={60} value={item.name}
          onChange={event => update(item.id, { name: event.target.value })} />
        <div className="ai-pantry-amount">
          <input aria-label={'Amount for pantry item ' + (index + 1)} type="number" inputMode="numeric"
            min={1} max={999_999} step={1} value={item.quantity || ''}
            onChange={event => update(item.id, { quantity: Number(event.target.value) })} />
          <select aria-label={'Unit for pantry item ' + (index + 1)} value={item.unit}
            onChange={event => update(item.id, { unit: event.target.value as PantryItem['unit'] })}>
            {pantryUnits.map(unit => <option key={unit} value={unit}>{unit}</option>)}
          </select>
        </div>
      </div>
      <button className="icon-button" type="button" aria-label={'Remove pantry item ' + (index + 1)}
        onClick={() => onChange(items.filter(line => line.id !== item.id))}><X size={18} /></button>
    </div>)}
    <button className="text-button" type="button" onClick={() => onChange([...items, {
      id: 'pantry-' + crypto.randomUUID(), name: '', quantity: 1, unit: 'packs',
    }])}><Plus size={16} /> Add pantry item</button>
  </fieldset>
}

export function AmountForm({ id, label, initial, saving, onSave }: {
  id: string; label: string; initial?: number; saving: boolean; onSave: (amount: number) => void;
}) {
  const [amount, setAmount] = useState(initial === undefined ? '' : inputMoney(initial))
  const [error, setError] = useState('')
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    const result = parseMoney(amount)
    if (result === undefined) setError('Enter an amount like 6.50.')
    else onSave(result)
  }}>
    <MoneyField id={id} label={label} amount={amount} onChange={setAmount} />
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary button-wide" disabled={saving}>Save amount <Check size={18} /></button>
  </form>
}

export function BeverageForm({ options, selected, sample, saving, onSave }: {
  options: Beverage[]; selected?: Beverage; sample: boolean; saving: boolean; onSave: (beverage?: Beverage) => void;
}) {
  const custom = selected && !options.some(item => item.id === selected.id) ? selected : undefined
  const [adding, setAdding] = useState(!options.length)
  const [name, setName] = useState(custom?.name ?? '')
  const [amount, setAmount] = useState(custom ? inputMoney(custom.price) : '')
  const [error, setError] = useState('')
  if (adding) return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    const price = parseMoney(amount)
    if (!name.trim() || price === undefined) return setError('Enter a drink name and an estimated price.')
    onSave({ id: custom?.id ?? 'drink-' + crypto.randomUUID(), name: name.trim(), price })
  }}>
    <label className="field">Drink name
      <input value={name} maxLength={65} required onChange={event => setName(event.target.value)} />
    </label>
    <MoneyField id="drink-price" label="Estimated price" amount={amount} onChange={setAmount} />
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary button-wide" disabled={saving}>Save drink <Check size={18} /></button>
    {options.length > 0 && <button type="button" className="text-button" onClick={() => setAdding(false)}>Back to drinks</button>}
    {selected && !options.length && <button type="button" className="text-button" disabled={saving} onClick={() => onSave()}>Remove drink</button>}
  </form>
  return <div className="picker">
    {sample && <p className="subtle">Sample prices for the pilot</p>}
    {options.map(item => <button className="drink-option" key={item.id} type="button" disabled={saving}
      aria-pressed={item.id === selected?.id} onClick={() => onSave(item)}>
      <strong>{item.name}</strong><b>{money(item.price)}</b>
    </button>)}
    <button type="button" className="button button-soft button-wide" onClick={() => setAdding(true)}>
      <Plus size={18} /> {custom ? 'Edit your own drink' : 'Add your own drink'}
    </button>
    {selected && <button type="button" className="text-button" disabled={saving} onClick={() => onSave()}>Remove drink</button>}
  </div>
}

type GroceryLine = { id: string; name: string; ingredientId: string; units: string }
const emptyGroceryLine = (): GroceryLine => ({ id: crypto.randomUUID(), name: '', ingredientId: '', units: '' })

export function GroceryForm({ catalogue, saving, onSave }: {
  catalogue: Catalogue; saving: boolean;
  onSave: (receipt: Pick<Transaction, 'amount' | 'packs' | 'groceryItems'>) => void;
}) {
  const [items, setItems] = useState(() => [emptyGroceryLine()])
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [showLinks, setShowLinks] = useState(false)
  const namedItems = items.filter(item => item.name.trim())
  function updateItem(id: string, change: Partial<GroceryLine>) {
    setItems(current => current.map(item => item.id === id ? { ...item, ...change } : item))
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const actual = parseMoney(amount)
    if (actual === undefined) return setError('Enter the total paid for these groceries.')
    const groceryItems = items.map(item => item.name.trim())
    if (groceryItems.some(name => !name)) return setError('Enter a name for each grocery item.')
    const owned = new Map<string, number>()
    for (const { ingredientId, units } of items) {
      if (!ingredientId) continue
      if (!catalogue.ingredients.some(ingredient => ingredient.id === ingredientId)) {
        setShowLinks(true)
        return setError('Choose an available recipe ingredient or select Spending only.')
      }
      const quantity = Number(units)
      const total = (owned.get(ingredientId) ?? 0) + quantity
      if (!Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(total)) {
        setShowLinks(true)
        return setError('Enter a positive whole amount for each linked ingredient.')
      }
      owned.set(ingredientId, total)
    }
    onSave({ amount: actual, groceryItems, packs: Object.fromEntries(owned) })
  }
  return <form className="form-stack grocery-form" onSubmit={submit} onChange={() => setError('')}>
    <fieldset className="grocery-items">
      <legend>Items bought</legend>
      {items.map((item, index) => <div className="grocery-item-name" key={item.id}>
        <div className="field">
          <input value={item.name} maxLength={80} required autoFocus={index > 0} aria-label={'Item ' + (index + 1) + ' name'}
            placeholder={index === 0 ? 'Example: Oat milk' : 'Item name'}
            onChange={event => updateItem(item.id, { name: event.target.value })} />
        </div>
        {items.length > 1 && <button type="button" className="icon-button" aria-label={'Remove item ' + (index + 1)}
          onClick={() => {
            setItems(current => current.filter(line => line.id !== item.id))
            setError('')
          }}><X size={18} /></button>}
      </div>)}
      <button type="button" className="text-button grocery-add" onClick={() => setItems([...items, emptyGroceryLine()])}>
        <Plus size={16} /> Add item
      </button>
    </fieldset>
    <MoneyField id="receipt" label="Total paid" amount={amount} onChange={setAmount} />
    {catalogue.ingredients.length > 0 && namedItems.length > 0 && <div className="grocery-tracking">
      <button type="button" className="text-button grocery-disclosure" aria-expanded={showLinks}
        aria-controls="receipt-links" onClick={() => setShowLinks(!showLinks)}>
        Link to meal plan <ChevronDown size={16} />
      </button>
      <div id="receipt-links" hidden={!showLinks}>
        {showLinks && <>
          <p className="subtle">Linked quantities reduce what you still need to buy.</p>
          {namedItems.map(item => {
            const ingredient = catalogue.ingredients.find(entry => entry.id === item.ingredientId)
            return <fieldset className="grocery-match" key={item.id}>
              <legend>{item.name.trim()}</legend>
              <label className="field">Recipe ingredient
                <select value={item.ingredientId} onChange={event => updateItem(item.id, { ingredientId: event.target.value, units: '' })}>
                  <option value="">Spending only</option>
                  {catalogue.ingredients.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
                </select>
              </label>
              {ingredient && <label className="field">Amount bought ({ingredient.unit})
                <input type="number" inputMode="numeric" min={1} max={Number.MAX_SAFE_INTEGER} step={1}
                  value={item.units} onChange={event => updateItem(item.id, { units: event.target.value })} />
              </label>}
            </fieldset>
          })}
        </>}
      </div>
    </div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary button-wide" disabled={saving}>Save purchase <Check size={18} /></button>
  </form>
}

export function CustomMealForm({ stalls, forSlot, saving, onBack, onSave }: {
  stalls: Stall[]; forSlot?: { date: string; slot: Slot }; saving: boolean;
  onBack: () => void; onSave: (dish: Dish) => void;
}) {
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [shop, setShop] = useState('')
  const [otherShop, setOtherShop] = useState('')
  const [slots, setSlots] = useState<Slot[]>([...slotNames])
  const [foodTags, setTags] = useState<Tag[]>([])
  const [error, setError] = useState('')
  const campusStalls = stalls.filter(stall => !forSlot ||
    (stall.days.includes(dayOfWeek(forSlot.date)) && stall.slots.includes(forSlot.slot)))
  const campusStall = campusStalls.find(stall => shop === 'campus:' + stall.id)
  const availableSlots = campusStall?.slots ?? slotNames
  const mealSlots = availableSlots.filter(slot => slots.includes(slot))
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    const price = parseMoney(amount)
    if (!name.trim() || price === undefined || !mealSlots.length) return setError('Enter a name, a price, and at least one mealtime.')
    if (shop === 'other' && !otherShop.trim()) return setError('Enter the shop name or choose No shop.')
    onSave({ id: 'custom-' + crypto.randomUUID(), name: name.trim(),
      stall: campusStall?.id ?? '',
      shopName: campusStall?.name ?? (shop === 'other' ? otherShop.trim() : undefined),
      price, slots: mealSlots, tags: foodTags })
  }}>
    <label className="field">Meal name<input value={name} onChange={event => setName(event.target.value)}
      placeholder="Example: Nasi ayam" required maxLength={65} /></label>
    <MoneyField id="custom-price" label="Usual price" amount={amount} onChange={setAmount} />
    <label className="field">Stall or shop
      <select value={shop} onChange={event => {
        setShop(event.target.value)
        setSlots([...slotNames])
      }}>
        <option value="">No shop</option>
        {campusStalls.map(stall => <option key={stall.id} value={'campus:' + stall.id}>{stall.name}</option>)}
        <option value="other">Other shop</option>
      </select>
    </label>
    {shop === 'other' && <label className="field">Shop name
      <input value={otherShop} onChange={event => setOtherShop(event.target.value)} maxLength={55} required />
    </label>}
    <details>
      <summary>Mealtimes and food tags</summary>
      <div className="form-stack">
        <fieldset><legend>Available for</legend><div className="checks">
          {availableSlots.map(slot => <button className="option-chip capitalize" key={slot} type="button"
            aria-pressed={mealSlots.includes(slot)}
            disabled={forSlot?.slot === slot || (mealSlots.length === 1 && mealSlots[0] === slot)}
            onClick={() => setSlots(toggle(slots, slot))}>{slot}</button>)}
        </div></fieldset>
        <fieldset><legend>Food tags (optional)</legend><div className="checks">
          {tags.map(tag => <button className="option-chip" key={tag.id} type="button"
            aria-pressed={foodTags.includes(tag.id)} onClick={() => setTags(toggle(foodTags, tag.id))}>{tag.name}</button>)}
        </div></fieldset>
      </div>
    </details>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="button button-primary button-wide" disabled={saving}>Add meal <Plus size={18} /></button>
    <button className="text-button" type="button" disabled={saving} onClick={onBack}>Back</button>
  </form>
}

export function NasiCampurForm({ stalls, initial, sample, saving, onSave, onBack }: {
  stalls: Stall[]; initial?: Meal['nasiCampur']; sample: boolean; saving: boolean;
  onSave: (meal: Meal) => void; onBack: () => void;
}) {
  const [stallId, setStallId] = useState(() => stalls.find(stall => stall.id === initial?.stallId)?.id ?? stalls[0]?.id)
  const [quantities, setQuantities] = useState(() => new Map(
    initial?.stallId === stallId ? initial?.items.map(item => [item.id, String(item.quantity)]) : undefined,
  ))
  const stall = stalls.find(item => item.id === stallId)
  const items = stall?.nasiCampur ?? []
  const counts = new Map(items.map(item => [item.id, Number(quantities.get(item.id) ?? 0)]))
  const plate = stall && nasiCampurMeal(stall, counts)
  const invalid = !plate && Array.from(counts.values()).some(count => count !== 0)
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault()
    if (plate && !saving) onSave(plate)
  }}>
    {sample && <p className="subtle">Sample prices for the pilot</p>}
    <label className="field">Stall
      <select value={stall?.id ?? ''} disabled={saving || !stalls.length} onChange={event => {
        setStallId(event.target.value)
        setQuantities(new Map())
      }}>
        {!stall && <option value="" disabled>Choose a stall</option>}
        {stalls.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select>
    </label>
    {stall ? <fieldset disabled={saving}>
      <legend>Portions</legend>
      {items.map(item => <label className="quantity-row" key={item.id}>
        <span><strong>{item.name}</strong><small>{money(item.price)} per portion</small></span>
        <input type="number" inputMode="numeric" min={0} max={maxPortions} step={1} placeholder="0"
          aria-label={item.name + ' portions'} value={quantities.get(item.id) ?? ''}
          onChange={event => setQuantities(new Map(quantities).set(item.id, event.target.value))} />
      </label>)}
    </fieldset> : <p className="subtle">{stalls.length ? 'Choose a stall to see its menu.' : 'No stalls serve nasi campur for this meal.'}</p>}
    {invalid && <p className="form-error" role="alert">Enter 0 to {maxPortions} whole portions per item. The total must be below RM100,000.00.</p>}
    <div className="plate-total">
      <span>Estimated total</span><output>{invalid ? '—' : money(plate?.price ?? 0)}</output>
    </div>
    <button className="button button-primary button-wide" disabled={!plate || saving}>Save plate <Check size={18} /></button>
    <button className="text-button" type="button" onClick={onBack} disabled={saving}>Back to meals</button>
  </form>
}

export function MealPicker({ choices, onPick, onAdd, onBuild, editingPlate }: {
  choices: Meal[]; onPick: (meal: Meal) => void; onAdd: () => void; onBuild?: () => void; editingPlate: boolean;
}) {
  return <div className="picker">
    {onBuild && <button className="button button-soft button-wide picker-build" type="button" onClick={onBuild}>
      <Plus size={18} /> {editingPlate ? 'Edit nasi campur' : 'Build nasi campur'}
    </button>}
    {choices.length ? choices.map(meal => <button className="picker-row" type="button" key={meal.id} onClick={() => onPick(meal)}>
      <MealPhoto meal={meal} />
      <span><strong>{meal.name}</strong><small>{meal.detail}</small>
        {meal.availability && <small>{meal.availability}{meal.checked &&
          ' · checked ' + formatDate(meal.checked, { day: 'numeric', month: 'short' })}</small>}</span>
      <b>{money(meal.price)}</b>
    </button>) : <p className="subtle">{onBuild ? 'No other meals match this time.' : 'There are no matching meals for this time. Add a meal you usually buy.'}</p>}
    <button className="button button-soft button-wide" type="button" onClick={onAdd}><Plus size={18} /> Add a usual meal</button>
  </div>
}

export function CatalogueList({ catalogue, settings, date, onFavourite, onHide, onPrice, onAdd }: {
  catalogue: Catalogue; settings: Settings; date: string; onFavourite: (id: string) => void;
  onHide: (id: string) => void; onPrice: (dish: Dish) => void; onAdd: () => void;
}) {
  function dishRow(dish: Dish, personal: boolean) {
    const { stall, shopName, label, checked } = dishAvailability(dish, catalogue, date)
    const favourite = settings.favourites.includes(dish.id)
    const hidden = settings.hidden.includes(dish.id)
    const price = settings.overrides[dish.id]
    return <article className="catalogue-row" key={dish.id}>
      <div><strong>{dish.name}</strong>
        {personal && <small>{shopName} · {dish.slots.join(' and ')}</small>}
        {(!personal || stall) && <small>{label}{checked && ' · checked ' + formatDate(checked, { day: 'numeric', month: 'short' })}</small>}
        {price !== undefined && <small>Your price · {money(dish.price)} {personal ? 'when added' : 'on menu'}</small>}
      </div>
      <button className="text-button" type="button" onClick={() => onPrice(dish)}
        aria-label={'Set your price for ' + dish.name + ', currently ' + money(price ?? dish.price)}>{money(price ?? dish.price)}</button>
      <button className="icon-button" type="button" aria-pressed={favourite}
        aria-label={'Favourite ' + dish.name} onClick={() => onFavourite(dish.id)}><Heart size={18} fill={favourite ? 'currentColor' : 'none'} /></button>
      <button className="icon-button" type="button" aria-pressed={hidden} aria-label={'Hide ' + dish.name}
        onClick={() => onHide(dish.id)}>{hidden ? <EyeOff size={18} /> : <Eye size={18} />}</button>
    </article>
  }
  return <div className="catalogue-list">
    <section aria-labelledby="my-meals-heading">
      <h3 id="my-meals-heading">My meals</h3>
      <p className="subtle">Meals you add and prices you change stay on this device.</p>
      <button className="button button-soft button-wide" type="button" onClick={onAdd}><Plus size={18} /> Add a usual meal</button>
      {settings.custom.map(dish => dishRow(dish, true))}
    </section>
    <section className="form-stack" aria-labelledby="campus-menus-heading">
      <div>
        <h3 id="campus-menus-heading">Campus menus</h3>
        <p className="subtle">{catalogue.area}{catalogue.sample ? ' · Sample prices' : ''}</p>
        <p className="subtle">Availability for {formatDate(date, { weekday: 'long', day: 'numeric', month: 'short' })}</p>
      </div>
      {catalogue.stalls.map(stall => {
        const dishes = catalogue.dishes.filter(dish => dish.stall === stall.id)
        return dishes.length > 0 && <section key={stall.id}>
          <h4>{stall.name}</h4>
          <p className="subtle">{stall.hours}</p>
          {dishes.map(dish => dishRow(dish, false))}
        </section>
      })}
    </section>
    {catalogue.recipes.length > 0 && <section aria-labelledby="home-recipes-heading">
      <h3 id="home-recipes-heading">Home recipes</h3>
      {catalogue.recipes.map(recipe => <article className="catalogue-row recipe-favourite" key={recipe.id}>
        <div><strong>{recipe.name}</strong></div>
        <button className="icon-button" type="button" aria-pressed={settings.favourites.includes(recipe.id)}
          aria-label={'Favourite ' + recipe.name} onClick={() => onFavourite(recipe.id)}><Heart size={18}
          fill={settings.favourites.includes(recipe.id) ? 'currentColor' : 'none'} /></button>
        <button className="icon-button" type="button" aria-pressed={settings.hidden.includes(recipe.id)}
          aria-label={'Hide ' + recipe.name} onClick={() => onHide(recipe.id)}>
          {settings.hidden.includes(recipe.id) ? <EyeOff size={18} /> : <Eye size={18} />}</button>
      </article>)}
    </section>}
  </div>
}
