import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { Calendar } from 'lucide-react'

export default function LoginPage() {
  const [mode, setMode]       = useState('login')   // 'login' | 'register'
  const [form, setForm]       = useState({ name: '', email: '', password: '' })
  const [errors, setErrors]   = useState({})
  const [loading, setLoading] = useState(false)
  const { login, register }   = useAuth()
  const navigate              = useNavigate()

  const handle = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setErrors({})
    try {
      if (mode === 'login') {
        await login(form.email, form.password)
      } else {
        await register(form.name, form.email, form.password)
      }
      navigate('/admin')
    } catch (err) {
      const data = err.response?.data
      if (data?.errors) setErrors(data.errors)
      else setErrors({ global: data?.error || 'Something went wrong.' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f8faff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ width: '100%', maxWidth: 420 }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}>
            <Calendar size={32} color="#006BFF" />
            <span style={{ fontSize: 24, fontWeight: 800, color: '#111' }}>Scheduler</span>
          </Link>
          <p style={{ marginTop: 8, color: '#6b7280', fontSize: 14 }}>
            {mode === 'login' ? 'Welcome back!' : 'Create your scheduling page'}
          </p>
        </div>

        <div style={{ background: '#fff', borderRadius: 16, padding: 32, boxShadow: '0 4px 24px rgba(0,0,0,0.08)' }}>
          {/* Mode toggle */}
          <div style={{ display: 'flex', background: '#f3f4f6', borderRadius: 10, padding: 4, marginBottom: 24 }}>
            {['login','register'].map(m => (
              <button key={m} onClick={() => { setMode(m); setErrors({}) }}
                style={{ flex: 1, padding: '8px', border: 'none', borderRadius: 8, fontWeight: 600, fontSize: 14, cursor: 'pointer',
                  background: mode === m ? '#fff' : 'transparent',
                  color: mode === m ? '#111' : '#6b7280',
                  boxShadow: mode === m ? '0 1px 4px rgba(0,0,0,0.1)' : 'none' }}>
                {m === 'login' ? 'Sign In' : 'Sign Up'}
              </button>
            ))}
          </div>

          {errors.global && <ErrBox msg={errors.global} />}

          <form onSubmit={submit}>
            {mode === 'register' && (
              <Field label="Full Name" name="name" value={form.name} onChange={handle} error={errors.name} placeholder="Jane Smith" />
            )}
            <Field label="Email" name="email" type="email" value={form.email} onChange={handle} error={errors.email} placeholder="you@example.com" />
            <Field label="Password" name="password" type="password" value={form.password} onChange={handle} error={errors.password} placeholder="Min 8 characters" />

            <button type="submit" disabled={loading}
              style={{ width: '100%', padding: '13px', background: '#006BFF', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: 16, cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1, marginTop: 8 }}>
              {loading ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <p style={{ textAlign: 'center', marginTop: 20, fontSize: 13, color: '#6b7280' }}>
            Or try the demo: <Link to="/book/demo-host" style={{ color: '#006BFF', fontWeight: 600 }}>Book with Demo Host</Link>
          </p>
        </div>
      </div>
    </div>
  )
}

function Field({ label, name, type = 'text', value, onChange, error, placeholder }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>{label}</label>
      <input name={name} type={type} value={value} onChange={onChange} placeholder={placeholder}
        style={{ width: '100%', padding: '11px 14px', border: `1.5px solid ${error ? '#ef4444' : '#d1d5db'}`, borderRadius: 8, fontSize: 15, outline: 'none', boxSizing: 'border-box',
          background: '#fafafa' }} />
      {error && <p style={{ color: '#ef4444', fontSize: 12, marginTop: 4 }}>{error}</p>}
    </div>
  )
}

function ErrBox({ msg }) {
  return (
    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', marginBottom: 16, color: '#b91c1c', fontSize: 14 }}>
      {msg}
    </div>
  )
}
