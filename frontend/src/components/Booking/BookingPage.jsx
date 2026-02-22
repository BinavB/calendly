import { useState, useEffect, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { format, addMonths, subMonths, startOfMonth, endOfMonth,
         eachDayOfInterval, isSameMonth, isSameDay, isToday,
         isBefore, startOfDay, addDays } from 'date-fns'
import { getSlots, createBooking } from '../../services/api'
import { Calendar, Clock, ChevronLeft, ChevronRight, CheckCircle, Globe } from 'lucide-react'

// ── Colours ──────────────────────────────────────────────────────────────────
const BLUE  = '#006BFF'
const LIGHT = '#f0f6ff'

export default function BookingPage() {
  const { slug } = useParams()

  // ── State machine: 'calendar' → 'slots' → 'form' → 'confirmed' | 'error'
  const [step, setStep]         = useState('calendar')
  const [host, setHost]         = useState(null)
  const [slotMap, setSlotMap]   = useState({}) // { 'YYYY-MM-DD': [{start,end,available}] }
  const [currentMonth, setMonth]= useState(new Date())
  const [selectedDate, setDate] = useState(null)
  const [selectedSlot, setSlot] = useState(null)
  const [form, setForm]         = useState({ guest_name: '', guest_email: '', guest_notes: '' })
  const [formErrors, setFormErrors] = useState({})
  const [loading, setLoading]   = useState(false)
  const [booking, setBooking]   = useState(null)
  const [globalError, setGlobalError] = useState('')

  // ── Load slots for the next 60 days on mount ─────────────────────────────
  useEffect(() => {
    const from = format(new Date(), 'yyyy-MM-dd')
    const to   = format(addDays(new Date(), 60), 'yyyy-MM-dd')
    setLoading(true)
    getSlots(slug, from, to)
      .then(({ data }) => {
        setHost(data.host)
        // Build a map: date → slots[]
        const map = {}
        data.slots.forEach(s => {
          const day = s.start.slice(0, 10)
          if (!map[day]) map[day] = []
          map[day].push(s)
        })
        setSlotMap(map)
      })
      .catch(() => setGlobalError('Could not load availability. Check the link and try again.'))
      .finally(() => setLoading(false))
  }, [slug])

  // ── Calendar navigation ───────────────────────────────────────────────────
  const prevMonth = () => setMonth(m => subMonths(m, 1))
  const nextMonth = () => setMonth(m => addMonths(m, 1))

  const calendarDays = eachDayOfInterval({
    start: startOfMonth(currentMonth),
    end:   endOfMonth(currentMonth),
  })

  const hasSlots = (day) => {
    const key = format(day, 'yyyy-MM-dd')
    return slotMap[key]?.some(s => s.available)
  }

  const onDayClick = (day) => {
    if (isBefore(startOfDay(day), startOfDay(new Date()))) return
    if (!hasSlots(day)) return
    setDate(day)
    setSlot(null)
    setStep('slots')
  }

  // ── Booking form ──────────────────────────────────────────────────────────
  const handleInput = (e) => {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))
    setFormErrors(fe => ({ ...fe, [e.target.name]: '' }))
  }

  const validate = () => {
    const errs = {}
    if (form.guest_name.trim().length < 2) errs.guest_name = 'Please enter your name.'
    if (!/\S+@\S+\.\S+/.test(form.guest_email))  errs.guest_email = 'Valid email required.'
    return errs
  }

  const confirmBooking = async (e) => {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length) { setFormErrors(errs); return }

    setLoading(true)
    setGlobalError('')
    try {
      const { data } = await createBooking(slug, { ...form, slot_start: selectedSlot.start })
      setBooking(data.booking)
      setStep('confirmed')
    } catch (err) {
      const msg = err.response?.data?.error || 'Booking failed. Please try again.'
      if (err.response?.status === 409) {
        // Slot taken — refresh
        setGlobalError(msg)
        setStep('calendar')
        setDate(null); setSlot(null)
      } else {
        setGlobalError(msg)
      }
    } finally {
      setLoading(false)
    }
  }

  // ── UI ────────────────────────────────────────────────────────────────────
  if (globalError && step === 'calendar') {
    return (
      <PageShell>
        <div style={{ textAlign: 'center', padding: 40 }}>
          <p style={{ color: '#ef4444', fontSize: 16 }}>{globalError}</p>
          <button onClick={() => { setGlobalError(''); setStep('calendar') }}
            style={btnStyle(BLUE)}>Try Again</button>
        </div>
      </PageShell>
    )
  }

  return (
    <PageShell>
      {loading && step === 'calendar' && !host && (
        <div style={{ textAlign: 'center', padding: 60, color: '#6b7280' }}>Loading…</div>
      )}

      {/* ── CONFIRMED ─────────────────────────────────────────────────────── */}
      {step === 'confirmed' && booking && (
        <ConfirmationView booking={booking} host={host} />
      )}

      {/* ── CALENDAR + SLOTS side-by-side ──────────────────────────────────── */}
      {(step === 'calendar' || step === 'slots') && host && (
        <div style={{ display: 'flex', gap: 0, flexWrap: 'wrap', minHeight: 520 }}>
          {/* Left panel – host info + calendar */}
          <div style={{ flex: '0 0 340px', borderRight: '1px solid #e5e7eb', padding: 32 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 24 }}>
              <Avatar name={host.name} />
              <div>
                <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>You're booking with</p>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{host.name}</h2>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#374151', fontSize: 14, marginBottom: 24 }}>
              <Clock size={15} color={BLUE} />
              <span>30 minute meeting</span>
              <Globe size={15} color="#9ca3af" style={{ marginLeft: 8 }} />
              <span style={{ color: '#9ca3af' }}>{Intl.DateTimeFormat().resolvedOptions().timeZone}</span>
            </div>

            {/* Calendar */}
            <div style={{ background: '#fafafa', borderRadius: 12, padding: 16 }}>
              {/* Month header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <button onClick={prevMonth} style={iconBtn}><ChevronLeft size={18} /></button>
                <span style={{ fontWeight: 700, fontSize: 15 }}>{format(currentMonth, 'MMMM yyyy')}</span>
                <button onClick={nextMonth} style={iconBtn}><ChevronRight size={18} /></button>
              </div>

              {/* Day labels */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2, marginBottom: 4 }}>
                {['Su','Mo','Tu','We','Th','Fr','Sa'].map(d => (
                  <div key={d} style={{ textAlign: 'center', fontSize: 11, color: '#9ca3af', fontWeight: 600, padding: '4px 0' }}>{d}</div>
                ))}
              </div>

              {/* Days */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2 }}>
                {/* Offset */}
                {Array(calendarDays[0].getDay()).fill(null).map((_, i) => (
                  <div key={`e${i}`} />
                ))}
                {calendarDays.map(day => {
                  const past      = isBefore(startOfDay(day), startOfDay(new Date()))
                  const available = hasSlots(day)
                  const selected  = selectedDate && isSameDay(day, selectedDate)
                  const today     = isToday(day)
                  const inMonth   = isSameMonth(day, currentMonth)

                  let bg    = 'transparent'
                  let color = inMonth ? '#111' : '#d1d5db'
                  let cursor= 'default'
                  let fontW = 400

                  if (past)      { color = '#d1d5db' }
                  if (available && !past) { cursor = 'pointer'; color = BLUE; fontW = 600 }
                  if (selected)  { bg = BLUE; color = '#fff' }
                  if (today && !selected) { fontW = 700 }

                  return (
                    <div key={day.toISOString()}
                      onClick={() => !past && onDayClick(day)}
                      style={{ textAlign: 'center', padding: '7px 2px', borderRadius: 8, background: bg, color, cursor, fontWeight: fontW, fontSize: 13,
                        transition: 'background .15s',
                        ...(available && !past && !selected ? { ':hover': { background: LIGHT } } : {}) }}>
                      {format(day, 'd')}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Right panel – time slots */}
          {step === 'slots' && selectedDate && (
            <div style={{ flex: 1, padding: 32, minWidth: 260 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24 }}>
                <button onClick={() => { setStep('calendar'); setSlot(null) }} style={iconBtn}>
                  <ChevronLeft size={18} />
                </button>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                  {format(selectedDate, 'EEEE, MMMM d')}
                </h3>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 460, overflowY: 'auto', paddingRight: 4 }}>
                {(slotMap[format(selectedDate, 'yyyy-MM-dd')] || []).map(slot => {
                  const isSelected = selectedSlot?.start === slot.start
                  const time = formatLocalTime(slot.start)

                  if (!slot.available) {
                    return (
                      <div key={slot.start} style={{ padding: '12px 16px', borderRadius: 10, border: '1.5px solid #e5e7eb', color: '#d1d5db', fontSize: 15, position: 'relative', userSelect: 'none' }}>
                        {time}
                        <span style={{ position: 'absolute', right: 12, fontSize: 11, color: '#d1d5db' }}>Booked</span>
                      </div>
                    )
                  }

                  return isSelected ? (
                    <div key={slot.start} style={{ display: 'flex', gap: 8 }}>
                      <div style={{ flex: 1, padding: '12px 16px', borderRadius: 10, border: `2px solid ${BLUE}`, background: BLUE, color: '#fff', fontWeight: 700, fontSize: 15 }}>
                        {time}
                      </div>
                      <button onClick={() => setStep('form')}
                        style={{ ...btnStyle(BLUE), flex: '0 0 auto', padding: '0 20px', margin: 0 }}>
                        Confirm →
                      </button>
                    </div>
                  ) : (
                    <button key={slot.start} onClick={() => setSlot(slot)}
                      style={{ padding: '12px 16px', borderRadius: 10, border: `1.5px solid ${BLUE}`, background: 'transparent', color: BLUE, fontWeight: 600, fontSize: 15, cursor: 'pointer', textAlign: 'left', transition: 'background .15s' }}>
                      {time}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── BOOKING FORM ──────────────────────────────────────────────────── */}
      {step === 'form' && selectedSlot && (
        <div style={{ display: 'flex', gap: 0, flexWrap: 'wrap', minHeight: 480 }}>
          {/* Summary sidebar */}
          <div style={{ flex: '0 0 280px', borderRight: '1px solid #e5e7eb', padding: 32, background: '#fafafa' }}>
            <Avatar name={host?.name} size={52} />
            <h3 style={{ margin: '12px 0 4px' }}>{host?.name}</h3>
            <p style={{ margin: 0, color: '#6b7280', fontSize: 14 }}>30 Minute Meeting</p>
            <div style={{ marginTop: 24, padding: '14px 16px', background: LIGHT, borderRadius: 10 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: BLUE, fontWeight: 600, fontSize: 15 }}>
                <Calendar size={16} />
                {format(selectedDate, 'EEE, MMM d')}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: BLUE, fontWeight: 600, fontSize: 15, marginTop: 6 }}>
                <Clock size={16} />
                {formatLocalTime(selectedSlot.start)}
              </div>
            </div>
          </div>

          {/* Form */}
          <div style={{ flex: 1, padding: 32, minWidth: 280 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24 }}>
              <button onClick={() => setStep('slots')} style={iconBtn}><ChevronLeft size={18} /></button>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Enter your details</h3>
            </div>

            {globalError && <ErrBanner msg={globalError} onClose={() => setGlobalError('')} />}

            <form onSubmit={confirmBooking} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <FormField label="Name *" name="guest_name" value={form.guest_name} onChange={handleInput} error={formErrors.guest_name} placeholder="Your full name" />
              <FormField label="Email *" name="guest_email" type="email" value={form.guest_email} onChange={handleInput} error={formErrors.guest_email} placeholder="your@email.com" />
              <FormField label="Notes (optional)" name="guest_notes" value={form.guest_notes} onChange={handleInput} multiline placeholder="Anything you'd like the host to know?" />

              <button type="submit" disabled={loading}
                style={{ ...btnStyle(BLUE), marginTop: 8, opacity: loading ? 0.7 : 1 }}>
                {loading ? 'Booking…' : 'Schedule Meeting'}
              </button>
            </form>
          </div>
        </div>
      )}
    </PageShell>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function PageShell({ children }) {
  return (
    <div style={{ minHeight: '100vh', background: '#f8faff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: '#fff', borderRadius: 20, boxShadow: '0 8px 40px rgba(0,0,0,0.10)', maxWidth: 780, width: '100%', overflow: 'hidden' }}>
        {children}
      </div>
    </div>
  )
}

function ConfirmationView({ booking, host }) {
  return (
    <div style={{ textAlign: 'center', padding: 60 }}>
      <CheckCircle size={64} color="#22c55e" style={{ marginBottom: 20 }} />
      <h2 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 10px' }}>You're booked!</h2>
      <p style={{ color: '#6b7280', fontSize: 15, margin: '0 0 28px' }}>
        A confirmation has been sent to your email.
      </p>
      <div style={{ display: 'inline-block', background: '#f0fdf4', borderRadius: 12, padding: '20px 32px', border: '1px solid #bbf7d0', textAlign: 'left' }}>
        <div style={{ fontSize: 14, color: '#374151', lineHeight: 2 }}>
          <div><strong>With:</strong> {host?.name}</div>
          <div><strong>When:</strong> {formatLocalTime(booking.slot_start)}, {format(new Date(booking.slot_start), 'EEE MMM d yyyy')}</div>
          <div><strong>Duration:</strong> 30 minutes</div>
        </div>
      </div>
      <div style={{ marginTop: 32 }}>
        <a href="/" style={{ color: '#006BFF', fontSize: 14, textDecoration: 'underline' }}>← Back to home</a>
      </div>
    </div>
  )
}

function Avatar({ name = '', size = 44 }) {
  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', background: 'linear-gradient(135deg, #006BFF, #0052CC)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: size * 0.38 }}>
      {initials}
    </div>
  )
}

function FormField({ label, name, type = 'text', value, onChange, error, placeholder, multiline }) {
  const style = { width: '100%', padding: '11px 14px', border: `1.5px solid ${error ? '#ef4444' : '#d1d5db'}`, borderRadius: 8, fontSize: 15, outline: 'none', boxSizing: 'border-box', background: '#fafafa', fontFamily: 'inherit', resize: 'vertical' }
  return (
    <div>
      <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>{label}</label>
      {multiline
        ? <textarea name={name} value={value} onChange={onChange} placeholder={placeholder} rows={3} style={style} />
        : <input name={name} type={type} value={value} onChange={onChange} placeholder={placeholder} style={style} />}
      {error && <p style={{ color: '#ef4444', fontSize: 12, marginTop: 4, margin: '4px 0 0' }}>{error}</p>}
    </div>
  )
}

function ErrBanner({ msg, onClose }) {
  return (
    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: '#b91c1c', fontSize: 14, display: 'flex', justifyContent: 'space-between' }}>
      <span>{msg}</span>
      <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#b91c1c', fontWeight: 700 }}>✕</button>
    </div>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Convert UTC datetime string to local time string */
function formatLocalTime(utcStr) {
  const d = new Date(utcStr.replace(' ', 'T') + 'Z')
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

// Styles
const iconBtn = { background: 'none', border: 'none', cursor: 'pointer', padding: 6, borderRadius: 8, display: 'flex', alignItems: 'center', color: '#374151' }

function btnStyle(bg) {
  return { background: bg, color: '#fff', border: 'none', borderRadius: 10, padding: '13px 24px', fontWeight: 700, fontSize: 16, cursor: 'pointer', width: '100%', display: 'block' }
}
