import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import StarsBackground from './StarsBackground'

type MovementType = 'DEPÓSITO' | 'RETIRO'

type Movement = {
  id: string
  type: MovementType
  amount: number
  detail: string
  dateISO: string
  balanceAfter: number
}

const STORAGE_KEYS = {
  balance: 'prepago.balance',
  movements: 'prepago.movements',
  cardNumber: 'prepago.cardNumber',
  cardName: 'prepago.cardName',
  theme: 'prepago.theme',
}

function formatCurrency(value: number) {
  return value.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })
}

function formatDate(iso: string) {
  const d = new Date(iso)
  return d.toLocaleString('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function App() {
  const [balance, setBalance] = useState<number>(0)
  const [movements, setMovements] = useState<Movement[]>([])
  const [cardNumber, setCardNumber] = useState<string>('')
  const [cardName, setCardName] = useState<string>('Usuario')
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')

  const [amountInput, setAmountInput] = useState<string>('')
  const [detailInput, setDetailInput] = useState<string>('')
  const [error, setError] = useState<string>('')
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const audioCtxRef = useRef<AudioContext | null>(null)

  // Cargar desde localStorage
  useEffect(() => {
    const savedBalance = localStorage.getItem(STORAGE_KEYS.balance)
    const savedMovements = localStorage.getItem(STORAGE_KEYS.movements)
    const savedCardNumber = localStorage.getItem(STORAGE_KEYS.cardNumber)
    const savedCardName = localStorage.getItem(STORAGE_KEYS.cardName)
    const savedTheme = localStorage.getItem(STORAGE_KEYS.theme)
    if (savedBalance) {
      const parsed = Number(savedBalance)
      if (!Number.isNaN(parsed)) setBalance(parsed)
    }
    if (savedMovements) {
      try {
        const parsed = JSON.parse(savedMovements) as Movement[]
        if (Array.isArray(parsed)) setMovements(parsed)
      } catch {}
    }
    if (savedCardNumber) {
      setCardNumber(savedCardNumber)
    } else {
      const gen = generateCardNumber()
      setCardNumber(gen)
      localStorage.setItem(STORAGE_KEYS.cardNumber, gen)
    }
    if (savedCardName) setCardName(savedCardName)
    if (savedTheme === 'light' || savedTheme === 'dark') setTheme(savedTheme)
  }, [])

  // Guardar en localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.balance, String(balance))
  }, [balance])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.movements, JSON.stringify(movements))
  }, [movements])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.cardName, cardName)
  }, [cardName])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.theme, theme)
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const isAmountValid = useMemo(() => {
    const value = Number(amountInput)
    return amountInput.trim() !== '' && !Number.isNaN(value) && value > 0
  }, [amountInput])

  function clearForm() {
    setAmountInput('')
    setDetailInput('')
    setError('')
  }

  function showToast(type: 'success' | 'error', text: string) {
    setToast({ type, text })
    window.clearTimeout((showToast as any)._t)
    ;(showToast as any)._t = window.setTimeout(() => setToast(null), 2000)
  }

  function ensureAudio() {
    if (!audioCtxRef.current) {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext
      audioCtxRef.current = new Ctx()
    }
    return audioCtxRef.current!
  }

  // Sonido tipo "cash" para depósito (breve arpegio descendente)
  function playCashSound() {
    const ctx = ensureAudio()
    const now = ctx.currentTime
    const freqs = [880, 660, 495]
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = f
      gain.gain.setValueAtTime(0.0001, now + i * 0.06)
      gain.gain.exponentialRampToValueAtTime(0.25, now + i * 0.06 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.06 + 0.18)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + i * 0.06)
      osc.stop(now + i * 0.06 + 0.2)
    })
  }

  // Sonido seco "tock" para retiro (breve pulso percutivo)
  function playTockSound() {
    const ctx = ensureAudio()
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'square'
    osc.frequency.setValueAtTime(220, now)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.35, now + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.14)
  }

  function generateCardNumber() {
    const digits = Array.from({ length: 16 }, () => Math.floor(Math.random() * 10)).join('')
    return digits
      .match(/.{1,4}/g)!
      .join(' ')
  }

  function addMovement(type: MovementType, amount: number, detail: string) {
    const dateISO = new Date().toISOString()
    const newBalance = type === 'DEPÓSITO' ? balance + amount : balance - amount
    const movement: Movement = {
      id: crypto.randomUUID(),
      type,
      amount,
      detail: detail.trim() || (type === 'DEPÓSITO' ? 'Depósito' : 'Retiro'),
      dateISO,
      balanceAfter: newBalance,
    }
    setMovements((prev) => [movement, ...prev])
    setBalance(newBalance)
  }

  function onDeposit() {
    setError('')
    if (!isAmountValid) {
      setError('Ingresa un monto válido mayor a 0')
      showToast('error', 'Monto inválido')
      return
    }
    const amount = Number(amountInput)
    addMovement('DEPÓSITO', amount, detailInput)
    playCashSound()
    showToast('success', 'Depósito realizado')
    clearForm()
  }

  function onWithdraw() {
    setError('')
    if (!isAmountValid) {
      setError('Ingresa un monto válido mayor a 0')
      showToast('error', 'Monto inválido')
      return
    }
    const amount = Number(amountInput)
    if (amount > balance) {
      setError('Fondos insuficientes')
      playTockSound()
      showToast('error', 'Fondos insuficientes')
      return
    }
    addMovement('RETIRO', amount, detailInput)
    playTockSound()
    showToast('success', 'Retiro realizado')
    clearForm()
  }

  return (
    <div className="prepago-root">
      <StarsBackground />
      <header className="topbar">
        <h1>Tarjeta Prepagada</h1>
        <div className="theme-toggle">
          <button className="btn small" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}
          </button>
        </div>
      </header>

      <section className="card-visual">
        <div className="card-surface">
          <div className="row top">
            <span className="brand">TypeScript Bank</span>
            <span className="chip" aria-hidden/>
          </div>
          <div className="number" aria-label="Número de tarjeta">{cardNumber}</div>
          <div className="row bottom">
            <div className="holder">
              <span className="label">TITULAR</span>
              <span className="value">{cardName || 'Usuario'}</span>
            </div>
            <div className="exp">
              <span className="label">EXP</span>
              <span className="value">12/29</span>
            </div>
          </div>
        </div>
      </section>

      <section className="card-balance">
        <div className="label">Saldo actual</div>
        <div className="value">{formatCurrency(balance)}</div>
      </section>

      <section className="actions">
        <div className="field-group">
          <label>Nombre en tarjeta</label>
          <input
            type="text"
            value={cardName}
            onChange={(e) => setCardName(e.target.value.slice(0, 26))}
            placeholder="Tu nombre"
          />
        </div>
        <div className="field-group">
          <label>Monto</label>
          <input
            type="number"
            inputMode="decimal"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="0.00"
            min="0"
            step="0.01"
          />
        </div>
        <div className="field-group">
          <label>Detalle</label>
          <input
            type="text"
            value={detailInput}
            onChange={(e) => setDetailInput(e.target.value)}
            placeholder="Descripción opcional"
          />
        </div>
        {error && <div className="error">{error}</div>}
        <div className="buttons">
          <button className="btn deposit" onClick={onDeposit} disabled={!isAmountValid}>
            Depositar
          </button>
          <button className="btn withdraw" onClick={onWithdraw} disabled={!isAmountValid}>
            Retirar
          </button>
        </div>
      </section>

      <section className="movements">
        <h2>Movimientos</h2>
        {movements.length === 0 ? (
          <div className="empty">Aún no hay movimientos</div>
        ) : (
          <ul className="movement-list">
            {movements.map((m) => (
              <li key={m.id} className={`movement-item ${m.type === 'DEPÓSITO' ? 'in' : 'out'}`}>
                <div className="row top">
                  <span className="type">{m.type}</span>
                  <span className="amount">
                    {m.type === 'DEPÓSITO' ? '+' : '-'}{formatCurrency(m.amount)}
                  </span>
                </div>
                <div className="row mid">
                  <span className="detail">{m.detail}</span>
                  <span className="date">{formatDate(m.dateISO)}</span>
                </div>
                <div className="row bottom">
                  <span className="balance-after">Saldo después: {formatCurrency(m.balanceAfter)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {toast && (
        <div className={`toast ${toast.type}`}>
          {toast.text}
        </div>
      )}
    </div>
  )
}

export default App
