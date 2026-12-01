export interface User {
  id: string
  nome: string
  email: string
  motorista_id?: string | null
  setor_id?: string | null
  setor_nome?: string | null
  perfis?: { id: string; nome: string }[]
  permissoes?: string[]
  permissoesHerdadas?: string[]
}

export interface Delegation {
  usuarios: User[]
  permissoesDisponiveis: string[]
}
