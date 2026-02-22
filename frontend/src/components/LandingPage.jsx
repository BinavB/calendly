import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { Calendar, Clock, CheckCircle } from 'lucide-react'

export default function LandingPage() {
  const { user } = useAuth()

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #006BFF 0%, #0052CC 100%)' }}>
      {/* Navbar */}
      <nav style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 40px', maxWidth: 1100, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Calendar size={28} color="#fff" />
          <span style={{ fontSize: 22, fontWeight: 700, color: '#fff' }}>Scheduler</span>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          {user ? (
            <>
              <Link to="/book/demo-host" style={linkStyle('#006BFF', '#fff', '#fff')}>Try Demo</Link>
              <Link to="/admin" style={linkStyle('#fff', '#006BFF')}>Dashboard</Link>
            </>
          ) : (
            <>
              <Link to="/book/demo-host" style={linkStyle('transparent', '#fff', '#fff', true)}>Try Demo</Link>
              <Link to="/login" style={linkStyle('#fff', '#006BFF')}>Sign In</Link>
            </>
          )}
        </div>
      </nav>

      {/* Hero */}
      <div style={{ textAlign: 'center', padding: '80px 20px 60px', color: '#fff' }}>
        <h1 style={{ fontSize: 'clamp(32px, 6vw, 58px)', fontWeight: 800, margin: '0 0 20px', lineHeight: 1.1 }}>
          Scheduling, made simple
        </h1>
        <p style={{ fontSize: 20, opacity: 0.9, maxWidth: 520, margin: '0 auto 40px' }}>
          Share your link. Let guests pick a slot. Get booked — no back-and-forth.
        </p>
        <Link to={user ? '/admin' : '/login'}
          style={{ background: '#fff', color: '#006BFF', padding: '16px 40px', borderRadius: 50, fontWeight: 700, fontSize: 17, textDecoration: 'none', display: 'inline-block' }}>
          {user ? 'Go to Dashboard' : 'Get Started Free'}
        </Link>
        <div style={{ marginTop: 16 }}>
          <Link to="/book/demo-host" style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14, textDecoration: 'underline' }}>
            See a live example →
          </Link>
        </div>
      </div>

      {/* Feature cards */}
      <div style={{ display: 'flex', gap: 24, justifyContent: 'center', padding: '0 20px 80px', flexWrap: 'wrap' }}>
        {[
          { icon: <Calendar size={28} />, title: 'Pick any date', desc: 'Guests browse your calendar and choose what works for them.' },
          { icon: <Clock size={28} />,    title: '30-min slots',  desc: 'Automatic 30-minute time slots based on your availability rules.' },
          { icon: <CheckCircle size={28} />, title: 'Instant confirm', desc: 'Guest & host both receive an email confirmation right away.' },
        ].map(f => (
          <div key={f.title} style={{ background: 'rgba(255,255,255,0.12)', backdropFilter: 'blur(10px)', borderRadius: 16, padding: '28px 32px', maxWidth: 280, color: '#fff', textAlign: 'center' }}>
            <div style={{ marginBottom: 12, opacity: 0.9 }}>{f.icon}</div>
            <h3 style={{ margin: '0 0 8px', fontSize: 18 }}>{f.title}</h3>
            <p style={{ margin: 0, opacity: 0.8, fontSize: 14, lineHeight: 1.6 }}>{f.desc}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function linkStyle(bg, color, border, outlined = false) {
  return {
    background: bg,
    color: color,
    padding: '10px 22px',
    borderRadius: 50,
    fontWeight: 600,
    fontSize: 14,
    textDecoration: 'none',
    border: `2px solid ${border || bg}`,
  }
}
