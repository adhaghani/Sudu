import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDownUp, Check, ChefHat, CupSoda, ShoppingBag, Utensils, X } from 'lucide-react'
import { formatDate, inputMoney, money, type Beverage, type Meal, type Slot } from './model.ts'

export function Spoon({ size = 34 }: { size?: number }) {
  return <svg width={size} height={size} aria-hidden="true" viewBox="0 0 48 48">
    <path fill="currentColor" d="M35 5c5.5-1.1 9.4 1.9 8.8 6.4-.7 6-7.4 12.8-13.2 13.7-2 .3-3.8.1-5.3-.6L9.1 42.2a3.5 3.5 0 0 1-5-4.9l17.5-16.6c-.7-1.5-.8-3.2-.2-5 1.7-5.5 7.9-9.7 13.6-10.7Z"/>
  </svg>
}

export function MealPhoto({ meal, className = '' }: { meal: Meal; className?: string }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [meal.photo])
  return <div className={'meal-photo ' + className}>
    {meal.photo && !failed
      ? <img src={'./meals/' + meal.photo + '.webp'} alt="" loading="lazy" onError={() => setFailed(true)} />
      : <Utensils size={24} aria-hidden="true" />}
  </div>
}

export function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = 'dialog-heading'
  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => { if (element?.open) element.close() }
  }, [])
  return <dialog ref={dialog} className="sheet" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => {
      const rect = event.currentTarget.getBoundingClientRect()
      if (event.target === event.currentTarget &&
          (event.clientX < rect.left || event.clientX > rect.right ||
           event.clientY < rect.top || event.clientY > rect.bottom)) onClose()
    }}>
    <div className="sheet-head">
      <h2 id={titleId}>{title}</h2>
      <button className="icon-button" type="button" onClick={onClose} aria-label="Close"><X size={20} /></button>
    </div>
    <div className="sheet-body">{children}</div>
  </dialog>
}

export function MoneyField({ id, label, amount, onChange }: {
  id: string; label: string; amount: string; onChange: (value: string) => void;
}) {
  return <label className="field" htmlFor={id}>{label}
    <span className="money-field"><span>RM</span>
      <input id={id} type="text" inputMode="decimal" autoComplete="off" maxLength={8}
        value={amount} onChange={event => onChange(event.target.value)} required placeholder="0.00" />
    </span>
  </label>
}

export function MealRow({ slot, meal, done, elapsed, canLog, logged, onSwap, onLog, onRecipe, children }: {
  slot: Slot; meal?: Meal; done: boolean; elapsed: boolean; canLog: boolean; logged?: number;
  onSwap: () => void; onLog: () => void; onRecipe: () => void;
  children?: ReactNode;
}) {
  return <article className="meal-row">
    {meal ? <MealPhoto meal={meal} /> : <div className="meal-photo meal-photo-empty"><Utensils size={21} aria-hidden="true" /></div>}
    <div className="meal-body">
      <div className="meal-slot">{slot === 'lunch' ? 'Lunch' : 'Dinner'}
        {done && <span className="done"><Check size={14} /> Logged</span>}
      </div>
      <h3>{meal?.name ?? (elapsed ? 'Earlier meal' : 'Meal to plan')}</h3>
      {meal && <div className="meal-meta">
        {meal.mode === 'cook' ? <ChefHat size={17} aria-hidden="true" /> : <ShoppingBag size={17} aria-hidden="true" />}
        <span>{meal.mode === 'cook' ? 'Cook' : 'Buy'}</span>
        <strong>{money(logged ?? meal.price)}</strong>
        {meal.mode === 'cook' && <small>per portion</small>}
      </div>}
      {meal?.mode === 'buy' && <p className="meal-detail">{meal.detail}</p>}
      {meal?.nasiCampur && <p className="meal-detail plate-items">{meal.nasiCampur.items.map(item =>
        item.quantity > 1 ? `${item.quantity} × ${item.name}` : item.name).join(' · ')}</p>}
      {!done && (!elapsed || (meal && canLog)) &&
        <div className="meal-actions">
          {!elapsed && <button className="button button-soft" type="button" onClick={onSwap}
            aria-label={(meal ? 'Swap ' : 'Choose meal for ') + slot}>
            <ArrowDownUp size={16} />{meal ? 'Swap' : 'Choose meal'}
          </button>}
          {meal && canLog && <button className="button button-primary" type="button" onClick={onLog}
            aria-label={'Log meal for ' + slot}>Log meal</button>}
        </div>}
      {meal?.steps && <button type="button" className="text-button recipe-link" onClick={onRecipe}>View recipe</button>}
    </div>
    {children}
  </article>
}

export function BeverageRow({ slot, beverage, logged, canEdit, canLog, onEdit, onLog }: {
  slot: Slot; beverage?: Beverage; logged?: number; canEdit: boolean; canLog: boolean;
  onEdit: () => void; onLog: () => void;
}) {
  if (!beverage && !canEdit) return null
  return <div className="meal-drink">
    {beverage && <div className="drink-meta">
      <CupSoda size={17} aria-hidden="true" /><strong>{beverage.name}</strong><b>{money(logged ?? beverage.price)}</b>
      {logged !== undefined && <span className="done"><Check size={14} aria-hidden="true" /> Logged</span>}
    </div>}
    {(canEdit || (beverage && canLog)) && <div className="drink-actions">
      {canEdit && <button className="text-button" type="button" onClick={onEdit}
        aria-label={(beverage ? 'Change drink for ' : 'Add drink for ') + slot}>
        {!beverage && <CupSoda size={17} aria-hidden="true" />} {beverage ? 'Change drink' : 'Add drink'}
      </button>}
      {beverage && canLog && <button className="text-button" type="button" onClick={onLog} aria-label={'Log drink for ' + slot}>Log drink</button>}
    </div>}
  </div>
}

export const weekRange = (a: string, b: string) =>
  formatDate(a, { day: 'numeric', month: 'short' }) + ' – ' + formatDate(b, { day: 'numeric', month: 'short' })
export const starterAmount = (amount: number) => amount ? inputMoney(amount) : ''
