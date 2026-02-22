import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { getAdminBookings, getAvailability, saveAvailability } from '../../services/api'
import { Calendar, Clock, LogOut, Settings, CheckCircle, XCircle, User, Link2 } from 'lucide-react'
import { format } from 'date-fns'

const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const BLUE = '#006BFF'

export default function AdminPage() {
  const { user, logout }    = useAuth()
  const navigate            = useNavigate()
  const [tab, setTab]       = useState('bookings')      // 'bookings' | 'availability'
  const [bookings, setBookings]     = useState([])
  const [rules, setRules]           = useState([])
  const [blocked, setBlocked]       = useState([])
  const [loadingBook, setLoadingBook] = useState(true)
  const [savingAvail, setSavingAvail] = useState(false)
  const [notice, setNotice]         = useState('')

  useEffect(() => {
    getAdminBookings('confirmed')
      .then(r => setBookings(r.data.bookings))
      .catch(() => {})
      .finally(() => setLoadingBook(false))
  }, [])

  useEffect(() => {
    if (tab === 'availability') {
      getAvailability()
        .then(r => { setRules(r.data.rules); setBlocked(r.data.blocked) })
        .catch(() => {})
    }
  }, [tab])

  const handleLogout = () => { logout(); navigate('/login') }

  const bookingLink = `${window.location.origin}/book/${user?.slug}`

  // ── Availability editor state ────────────────────────────────────────────
  const isEnabled = (dow) => rules.some(r => r.day_of_week === dow)
  const getRule   = (dow) => rules.find(r => r.day_of_week === dow) || { start_time: '09:00', end_time: '17:00' }

  const toggleDay = (dow) => {
    if (isEnabled(dow)) {
      setRules(rules.filter(r => r.day_of_week !== dow))
    } else {
      setRules([...rules, { day_of_week: dow, start_time: '09:00', end_time: '17:00' }])
    }
  }

  const updateRule = (dow, field, val) => {
    setRules(rules.map(r => r.day_of_week === dow ? { ...r, [field]: val } : r))
  }

  const saveAvail = async () => {
    setSavingAvail(true)
    try {
      await saveAvailability(rules)
      setNotice('Availability saved!')
      setTimeout(() => setNotice(''), 3000)
    } catch {
      setNotice('Save failed. Please try again.')
    } finally {
      setSavingAvail(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f8faff', display: 'flex' }}>
      {/* ── Sidebar ──────────────────────────────────────────────────────── */}
      <aside style={{ width: 240, background: '#fff', borderRight: '1px solid #e5e7eb', padding: '24px 16px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 32, paddingLeft: 8 }}>
          <Calendar size={22} color={BLUE} />
          <span style={{ fontWeight: 800, fontSize: 18 }}>Scheduler</span>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
          <SideLink icon={<CheckCircle size={16} />} label="Bookings" active={tab === 'bookings'} onClick={() => setTab('bookings')} />
          <SideLink icon={<Settings size={16} />} label="Availability" active={tab === 'availability'} onClick={() => setTab('availability')} />
        </nav>

        <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: '50%', background: BLUE, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13 }}>
              {user?.name?.[0]?.toUpperCase()}
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{user?.name}</div>
              <div style={{ fontSize: 11, color: '#6b7280', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 140 }}>{user?.email}</div>
            </div>
          </div>
          <button onClick={handleLogout} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', fontSize: 13, padding: '6px 0' }}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </aside>

      {/* ── Main ─────────────────────────────────────────────────────────── */}
      <main style={{ flex: 1, padding: '32px 36px', maxWidth: 900 }}>
        {/* Booking link banner */}
        <div style={{ background: BLUE + '10', borderRadius: 12, padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28, flexWrap: 'wrap' }}>
          <Link2 size={18} color={BLUE} />
          <span style={{ fontSize: 14, color: '#374151' }}>Your booking link:</span>
          <a href={bookingLink} target="_blank" rel="noreferrer"
            style={{ fontSize: 14, color: BLUE, fontWeight: 600, wordBreak: 'break-all' }}>
            {bookingLink}
          </a>
          <button onClick={() => { navigator.clipboard.writeText(bookingLink); setNotice('Link copied!'); setTimeout(() => setNotice(''), 2000) }}
            style={{ marginLeft: 'auto', background: BLUE, color: '#fff', border: 'none', borderRadius: 8, padding: '6px 14px', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
            Copy
          </button>
        </div>

        {notice && <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 16px', marginBottom: 20, color: '#166534', fontSize: 14 }}>{notice}</div>}

        {/* ── BOOKINGS TAB ─────────────────────────────────────────────── */}
        {tab === 'bookings' && (
          <>
            <h2 style={{ margin: '0 0 20px', fontSize: 22, fontWeight: 800 }}>Upcoming Bookings</h2>
            {loadingBook && <p style={{ color: '#6b7280' }}>Loading…</p>}
            {!loadingBook && bookings.length === 0 && (
              <div style={{ textAlign: 'center', padding: '60px 0', color: '#9ca3af' }}>
                <Calendar size={48} style={{ marginBottom: 12 }} />
                <p>No confirmed bookings yet. Share your link to get started!</p>
              </div>
            )}
            {!loadingBook && bookings.length > 0 && (
              <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e5e7eb', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                  <thead>
                    <tr style={{ background: '#f9fafb' }}>
                      {['Guest','Email','Date','Time','Status'].map(h => (
                        <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 600, color: '#6b7280', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((b, i) => {
                      const start = new Date(b.slot_start.replace(' ', 'T') + 'Z')
                      return (
                        <tr key={b.id} style={{ borderTop: '1px solid #f3f4f6', background: i % 2 === 0 ? '#fff' : '#fafafa' }}>
                          <td style={{ padding: '14px 16px', fontWeight: 600 }}>{b.guest_name}</td>
                          <td style={{ padding: '14px 16px', color: '#6b7280' }}>{b.guest_email}</td>
                          <td style={{ padding: '14px 16px' }}>{format(start, 'EEE, MMM d')}</td>
                          <td style={{ padding: '14px 16px' }}>
                            {start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td style={{ padding: '14px 16px' }}>
                            <span style={{ background: '#f0fdf4', color: '#166534', borderRadius: 20, padding: '3px 10px', fontSize: 12, fontWeight: 600 }}>
                              Confirmed
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* ── AVAILABILITY TAB ─────────────────────────────────────────── */}
        {tab === 'availability' && (
          <>
            <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 800 }}>Set Your Availability</h2>
            <p style={{ margin: '0 0 24px', color: '#6b7280', fontSize: 14 }}>Choose which days and hours you're available for 30-minute meetings.</p>

            <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e5e7eb', overflow: 'hidden', marginBottom: 20 }}>
              {DAYS.map((day, dow) => {
                const enabled = isEnabled(dow)
                const rule    = getRule(dow)
                return (
                  <div key={dow} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 24px', borderBottom: dow < 6 ? '1px solid #f3f4f6' : 'none', flexWrap: 'wrap' }}>
                    {/* Toggle */}
                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', minWidth: 100 }}>
                      <div onClick={() => toggleDay(dow)} style={{ width: 42, height: 24, borderRadius: 12, background: enabled ? BLUE : '#d1d5db', position: 'relative', cursor: 'pointer', transition: 'background .2s' }}>
                        <div style={{ position: 'absolute', top: 3, left: enabled ? 21 : 3, width: 18, height: 18, borderRadius: '50%', background: '#fff', transition: 'left .2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
                      </div>
                      <span style={{ fontWeight: enabled ? 700 : 400, color: enabled ? '#111' : '#9ca3af', fontSize: 15 }}>{day}</span>
                    </label>

                    {enabled ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <TimeInput value={rule.start_time} onChange={v => updateRule(dow, 'start_time', v)} />
                        <span style={{ color: '#6b7280' }}>–</span>
                        <TimeInput value={rule.end_time} onChange={v => updateRule(dow, 'end_time', v)} />
                      </div>
                    ) : (
                      <span style={{ color: '#9ca3af', fontSize: 14 }}>Unavailable</span>
                    )}
                  </div>
                )
              })}
            </div>

            <button onClick={saveAvail} disabled={savingAvail}
              style={{ background: BLUE, color: '#fff', border: 'none', borderRadius: 10, padding: '13px 28px', fontWeight: 700, fontSize: 15, cursor: savingAvail ? 'not-allowed' : 'pointer', opacity: savingAvail ? 0.7 : 1 }}>
              {savingAvail ? 'Saving…' : 'Save Availability'}
            </button>
          </>
        )}
      </main>
    </div>
  )
}

function SideLink({ icon, label, active, onClick }) {
  return (
    <button onClick={onClick}
      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, border: 'none', background: active ? '#006BFF15' : 'transparent', color: active ? '#006BFF' : '#374151', fontWeight: active ? 700 : 500, fontSize: 14, cursor: 'pointer', width: '100%', textAlign: 'left' }}>
      {icon} {label}
    </button>
  )
}

function TimeInput({ value, onChange }) {
  return (
    <input type="time" value={value} onChange={e => onChange(e.target.value)}
      style={{ padding: '7px 10px', border: '1.5px solid #d1d5db', borderRadius: 8, fontSize: 14, background: '#fafafa', cursor: 'pointer' }} />
  )
}
