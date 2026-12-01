export type ContractType = 'Locação' | 'Manutenção' | 'Combustível' | 'Outro'

export interface Supplier {
  id: string
  nome: string
  cnpj: string | null
  telefone: string | null
  email: string | null
  endereco: string | null
  tipo_contrato: ContractType
  contrato_referencia: string | null
  ativo: boolean
  criado_em: string
  atualizado_em: string
}

export type SupplierInput = Pick<Supplier, 'nome' | 'tipo_contrato'> &
  Partial<
    Pick<Supplier, 'cnpj' | 'telefone' | 'email' | 'endereco' | 'contrato_referencia'>
  >
