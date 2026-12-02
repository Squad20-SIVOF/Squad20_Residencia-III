export type FineStatus = 'Pendente' | 'Paga' | 'Recurso' | 'Cancelada'
export type FineSeverity = 'Leve' | 'Média' | 'Grave' | 'Gravíssima'

export interface Fine {
  id: string
  veiculo_id: string
  motorista_id: string | null
  auto_infracao: string | null
  data_infracao: string
  local_infracao: string | null
  descricao: string
  gravidade: FineSeverity
  pontos: number
  valor: number | string
  status: FineStatus
  data_pagamento: string | null
  observacoes: string | null
  placa: string | null
  modelo: string | null
  motorista_nome: string | null
  criado_em: string
  atualizado_em: string
}

export interface FineInput {
  veiculo_id: string
  motorista_id: string | null
  auto_infracao: string | null
  data_infracao: string
  local_infracao: string | null
  descricao: string
  gravidade: FineSeverity
  pontos: number
  valor: number
  status: FineStatus
  data_pagamento: string | null
  observacoes: string | null
}

export interface FineOptions {
  veiculos: Array<{
    id: string
    placa: string
    modelo: string
    identificacao: string | null
  }>
  motoristas: Array<{ id: string; nome: string }>
}
