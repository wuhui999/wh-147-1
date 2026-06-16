import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
})

api.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const msg = err.response?.data?.detail || err.message || '请求失败'
    return Promise.reject(new Error(msg))
  }
)

export const orderApi = {
  list: () => api.get('/orders/'),
  create: (data) => api.post('/orders/', data),
  update: (id, data) => api.put(`/orders/${id}`, data),
  delete: (id) => api.delete(`/orders/${id}`),
  getRisk: (id) => api.get(`/orders/${id}/risk`),
  getMaterials: (id) => api.get(`/orders/${id}/materials`),
  updateMaterials: (id, materials) => api.put(`/orders/${id}/materials`, materials),
  recommendMaterials: (quantity, style) => api.get('/orders/materials/recommend', { params: { quantity, style } }),
}

export const processApi = {
  list: (orderId) => api.get('/processes/', { params: { order_id: orderId || undefined } }),
  start: (id, data) => api.post(`/processes/${id}/start`, data),
  complete: (id, data) => api.post(`/processes/${id}/complete`, data),
  rework: (id, data) => api.post(`/processes/${id}/rework`, data),
  getMaterials: (id) => api.get(`/processes/${id}/materials`),
}

export const workerApi = {
  list: (skill) => api.get('/workers/', { params: { skill: skill || undefined } }),
  create: (data) => api.post('/workers/', data),
  update: (id, data) => api.put(`/workers/${id}`, data),
  delete: (id) => api.delete(`/workers/${id}`),
  available: (processType) => api.get('/workers/available', { params: { process_type: processType } }),
}

export const inventoryApi = {
  list: (category) => api.get('/inventory/', { params: { category: category || undefined } }),
  create: (data) => api.post('/inventory/', data),
  update: (id, data) => api.put(`/inventory/${id}`, data),
  delete: (id) => api.delete(`/inventory/${id}`),
  deduct: (data) => api.post('/inventory/deduct', data),
  restock: (data) => api.post('/inventory/restock', data),
  lowStock: () => api.get('/inventory/low-stock'),
}

export const riskApi = {
  alerts: (resolved) => api.get('/risks/alerts', { params: { resolved } }),
  resolve: (id) => api.put(`/risks/${id}/resolve`),
  dashboard: () => api.get('/risks/dashboard'),
  scan: () => api.get('/risks/scan'),
}

export const statsApi = {
  summary: () => api.get('/stats/summary'),
}

export default api
