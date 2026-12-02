import { api } from '@/service/api'
import type { Supplier, SupplierInput } from '../types'

const endpoint = '/fornecedores'

export const supplierService = {
  async list() {
    return (await api<{ message: Supplier[] }>(endpoint)).message
  },
  async create(input: SupplierInput) {
    return (
      await api<{ message: Supplier }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(input),
      })
    ).message
  },
  async update(id: string, input: SupplierInput) {
    return (
      await api<{ message: Supplier }>(`${endpoint}/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      })
    ).message
  },
  remove(id: string) {
    return api<void>(`${endpoint}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
}
