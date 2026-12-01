import { api } from '@/service/api'
import type { Fine, FineInput, FineOptions } from '../types'

const endpoint = '/multas'

export const fineService = {
  async list() {
    return (await api<{ message: Fine[] }>(endpoint)).message
  },
  async options() {
    return (await api<{ message: FineOptions }>(`${endpoint}/opcoes`)).message
  },
  async create(input: FineInput) {
    return (
      await api<{ message: Fine }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(input),
      })
    ).message
  },
  async update(id: string, input: FineInput) {
    return (
      await api<{ message: Fine }>(`${endpoint}/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      })
    ).message
  },
  remove(id: string) {
    return api<void>(`${endpoint}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
}
