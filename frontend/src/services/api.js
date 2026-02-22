import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
})

// Attach JWT token if present
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// ── Auth ─────────────────────────────────────────────────────────────────
export const register = (data) => api.post('/auth/register', data)
export const login    = (data) => api.post('/auth/login', data)

// ── Public booking API ────────────────────────────────────────────────────
export const getSlots = (slug, from, to) =>
  api.get(`/hosts/${slug}/slots`, { params: { from, to } })

export const createBooking = (slug, data) =>
  api.post(`/hosts/${slug}/bookings`, data)

export const cancelBooking = (id, token) =>
  api.post(`/bookings/${id}/cancel`, null, { params: { token } })

// ── Admin API (JWT required) ───────────────────────────────────────────────
export const getAdminBookings   = (status = 'confirmed') =>
  api.get('/admin/bookings', { params: { status } })

export const getAvailability    = () => api.get('/admin/availability')
export const saveAvailability   = (rules)    => api.put('/admin/availability', { rules })

export default api
