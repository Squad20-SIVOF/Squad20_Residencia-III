import { useState, type FormEvent } from 'react'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { Card } from '@/components/Card'
import { CheckboxField } from '@/components/CheckboxField'
import styles from './ProfilesPanel.module.scss'

export interface Profile {
  id: string
  nome: string
  descricao: string | null
  codigo: string | null
  permissoes: string[]
}

export interface EditableProfile {
  id: string
  nome: string
  descricao: string
  permissoes: string[]
}

const PERMISSION_GROUPS = [
  {
    title: 'Solicitações e viagens',
    permissions: [
      ['solicitacoes:criar', 'Criar solicitações'],
      ['solicitacoes:ler-proprias', 'Consultar solicitações próprias'],
      ['solicitacoes:ler-setor', 'Consultar solicitações do próprio setor'],
      ['solicitacoes:gerenciar', 'Gerenciar solicitações institucionais'],
      ['viagens:ler-proprias', 'Consultar viagens próprias'],
      ['viagens:gerenciar', 'Gerenciar viagens'],
      ['viagens:atualizar-proprias', 'Atualizar viagens próprias'],
    ],
  },
  {
    title: 'Acessos do motorista',
    permissions: [
      ['veiculos:vistoriar-proprios', 'Registrar vistoria dos veículos vinculados'],
      ['abastecimentos:criar-proprio', 'Registrar abastecimento próprio'],
    ],
  },
  {
    title: 'Frota e operação',
    permissions: [
      ['veiculos:ler', 'Consultar veículos'],
      ['veiculos:gerenciar', 'Gerenciar veículos'],
      ['motoristas:ler', 'Consultar motoristas'],
      ['motoristas:gerenciar', 'Gerenciar motoristas'],
      ['manutencoes:ler', 'Consultar manutenções'],
      ['manutencoes:gerenciar', 'Gerenciar manutenções'],
      ['abastecimentos:ler', 'Consultar abastecimentos'],
      ['abastecimentos:gerenciar', 'Gerenciar abastecimentos'],
      ['fornecedores:ler', 'Consultar fornecedores'],
      ['fornecedores:gerenciar', 'Gerenciar fornecedores'],
      ['multas:ler', 'Consultar multas'],
      ['multas:gerenciar', 'Gerenciar multas'],
      ['notificacoes:ler', 'Consultar notificações'],
      ['notificacoes:gerenciar', 'Gerenciar notificações'],
    ],
  },
  {
    title: 'SVO e registros',
    permissions: [
      ['svo:registrar', 'Registrar atendimento SVO'],
      ['svo:ler', 'Consultar atendimentos SVO'],
      ['obitos:ler', 'Consultar registros de coleta'],
      ['obitos:gerenciar', 'Gerenciar registros de coleta'],
    ],
  },
  {
    title: 'Contas e perfis',
    permissions: [
      ['perfis:ler', 'Consultar perfis'],
      ['perfis:gerenciar', 'Gerenciar perfis'],
      ['usuarios:gerenciar-perfis', 'Atribuir perfis a usuários'],
      ['usuarios:gerenciar', 'Gerenciar usuários'],
      ['usuarios:delegar-permissoes', 'Delegar permissões individuais'],
    ],
  },
] as const

const ADMIN_REQUIRED: string[] = [
  'perfis:ler',
  'perfis:gerenciar',
  'usuarios:gerenciar-perfis',
]

interface Props {
  profiles: Profile[]
  saving: boolean
  onSave: (profile: EditableProfile) => Promise<void>
}

export function ProfilesPanel({ profiles, saving, onSave }: Props) {
  const [selectedId, setSelectedId] = useState('')
  const selected = profiles.find((profile) => profile.id === selectedId)
  const [draft, setDraft] = useState<{
    id: string
    description: string
    permissions: string[]
  } | null>(null)
  const activeDraft =
    selected && draft?.id === selected.id
      ? draft
      : selected
        ? {
            id: selected.id,
            description: selected.descricao ?? '',
            permissions: selected.permissoes,
          }
        : null
  const description = activeDraft?.description ?? ''
  const permissions = activeDraft?.permissions ?? []

  const requiredAdmin = selected?.codigo === 'administrador'
  const isDirty = Boolean(
    selected &&
    (description !== (selected.descricao ?? '') ||
      PERMISSION_GROUPS.some(({ permissions: group }) =>
        group.some(
          ([permission]) =>
            permissions.includes(permission) !== selected.permissoes.includes(permission),
        ),
      )),
  )

  function toggle(permission: string, checked: boolean) {
    if (!selected || !activeDraft) return
    setDraft({
      ...activeDraft,
      permissions: checked
        ? [...new Set([...permissions, permission])]
        : permissions.filter((item) => item !== permission),
    })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!selected || saving || !isDirty) return
    await onSave({
      id: selected.id,
      nome: selected.nome,
      descricao: description,
      permissoes: permissions,
    }).catch(() => undefined)
  }

  return (
    <Card className={styles.card}>
      <header className={styles.header}>
        <div>
          <h2>Perfis e permissões</h2>
          <p>
            Edite o conjunto de acessos do perfil. As permissões individuais delegadas a
            cada usuário continuam sendo configuradas separadamente.
          </p>
        </div>
        <Badge variant="info">Acesso por perfil</Badge>
      </header>

      {!profiles.length ? (
        <p className={styles.empty}>Nenhum perfil disponível para edição.</p>
      ) : (
        <form onSubmit={submit} className={styles.form}>
          <label className={styles.field} htmlFor="profile-permission-select">
            <span>Perfil de sistema ou personalizado</span>
            <select
              id="profile-permission-select"
              value={selectedId}
              disabled={saving}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              <option value="">Selecione um perfil</option>
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.nome} {profile.codigo ? '(sistema)' : '(personalizado)'}
                </option>
              ))}
            </select>
          </label>

          {selected && activeDraft && (
            <>
              <label className={styles.field} htmlFor="profile-description">
                <span>Descrição</span>
                <textarea
                  id="profile-description"
                  rows={3}
                  maxLength={255}
                  value={description}
                  disabled={saving}
                  onChange={(event) =>
                    setDraft({ ...activeDraft, description: event.target.value })
                  }
                />
                <small>{description.length}/255 caracteres</small>
              </label>

              <div className={styles.permissionHeading}>
                <div>
                  <h3>Permissões do perfil</h3>
                  <p>
                    As alterações passam a valer para todos os usuários com este perfil.
                  </p>
                </div>
                <Badge variant="neutral">{permissions.length} selecionadas</Badge>
              </div>

              {requiredAdmin && (
                <p className={styles.notice}>
                  O perfil Administrador precisa manter as permissões de gestão de perfis.
                </p>
              )}

              <div className={styles.groups}>
                {PERMISSION_GROUPS.map((group) => (
                  <fieldset key={group.title} className={styles.group} disabled={saving}>
                    <legend>{group.title}</legend>
                    {group.permissions.map(([permission, label]) => {
                      const required =
                        requiredAdmin && ADMIN_REQUIRED.includes(permission)
                      return (
                        <CheckboxField
                          key={permission}
                          variant="plain"
                          label={label}
                          description={permission}
                          checked={permissions.includes(permission)}
                          disabled={required || saving}
                          onChange={(checked) => toggle(permission, checked)}
                        />
                      )
                    })}
                  </fieldset>
                ))}
              </div>

              <footer className={styles.footer}>
                <p>
                  {isDirty
                    ? 'Há alterações não salvas.'
                    : 'Perfil sincronizado com o servidor.'}
                </p>
                <Button type="submit" disabled={saving || !isDirty} isLoading={saving}>
                  Salvar perfil
                </Button>
              </footer>
            </>
          )}
        </form>
      )}
    </Card>
  )
}
