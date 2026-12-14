import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, Mail, Send, Trash2, UserPlus, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { User } from '../api/auth'
import {
  changeRole,
  getTeam,
  inviteMember,
  removeMember,
  revokeInvite,
  type Member,
  type Role,
  type Workspace,
} from '../api/workspaces'
import { Panel } from '../components/Panel'
import { QueryView } from '../components/QueryView'
import { toast } from '../components/Toaster'
import { ROLE_LABELS, useCurrentWorkspace } from '../components/WorkspaceSwitcher'
import { switchWorkspace, WORKSPACES_KEY } from '../queryClient'

const ROLE_HELP: Record<Role, string> = {
  owner: 'Tudo, inclusive convidar pessoas e excluir o espaço',
  editor: 'Cria, edita e exclui links',
  viewer: 'Só vê os links e os acessos',
}
const ROLES: Role[] = ['owner', 'editor', 'viewer']

export function TeamPage({ user }: { user: User }) {
  const workspace = useCurrentWorkspace()
  if (!workspace) return null
  return <Team workspace={workspace} user={user} />
}

function Team({ workspace, user }: { workspace: Workspace; user: User }) {
  const queryClient = useQueryClient()
  const key = ['team', workspace.id]
  const team = useQuery({ queryKey: key, queryFn: ({ signal }) => getTeam(workspace.id, signal) })
  const isOwner = workspace.role === 'owner'
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: key })
    void queryClient.invalidateQueries({ queryKey: WORKSPACES_KEY })
  }

  const role = useMutation({
    mutationFn: ({ member, role }: { member: Member; role: Role }) => changeRole(workspace.id, member.user_id, role),
    onSuccess: (member) => toast(`${member.name} agora é ${ROLE_LABELS[member.role].toLowerCase()}.`),
    onError: (error) => toast(error.message),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (member: Member) => removeMember(workspace.id, member.user_id),
    onSuccess: (_, member) => {
      if (member.email === user.email) {
        switchWorkspace(queryClient, null)
        toast(`Você saiu de "${workspace.name}".`)
      } else toast(`${member.name} saiu do espaço.`)
    },
    onError: (error) => toast(error.message),
    onSettled: refresh,
  })
  const revoke = useMutation({
    mutationFn: (inviteId: number) => revokeInvite(workspace.id, inviteId),
    onSuccess: () => toast('Convite cancelado.'),
    onSettled: refresh,
  })

  return (
    <div className="max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Equipe</h1>
        <p className="text-muted mt-1 text-sm text-pretty">
          Quem participa de <strong className="text-ink font-medium">{workspace.name}</strong> vê os mesmos links e acessos.
        </p>
      </div>

      {isOwner && <InviteForm workspace={workspace} onInvited={refresh} />}

      <QueryView query={team}>
        {({ members, invites }) => (
          <div className="space-y-6">
            <Panel title={`Pessoas (${members.length})`} icon={Users}>
              <ul className="divide-line -mx-1 divide-y">
                {members.map((member) => {
                  const me = member.email === user.email
                  return (
                    <li key={member.user_id} className="flex flex-wrap items-center gap-3 px-1 py-3">
                      <span className="bg-accent-soft text-accent grid size-9 shrink-0 place-items-center rounded-full font-semibold uppercase" aria-hidden>
                        {member.name[0]}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {member.name} {me && <span className="text-muted text-sm font-normal">(você)</span>}
                        </p>
                        <p className="text-muted truncate text-sm">{member.email}</p>
                      </div>
                      {isOwner ? (
                        <select
                          aria-label={`Papel de ${member.name}`}
                          value={member.role}
                          disabled={role.isPending}
                          onChange={(event) => role.mutate({ member, role: event.target.value as Role })}
                          className="field h-9 w-auto text-sm"
                        >
                          {ROLES.map((option) => (
                            <option key={option} value={option}>{ROLE_LABELS[option]}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="bg-bg text-muted rounded-md px-2.5 py-1 text-sm">{ROLE_LABELS[member.role]}</span>
                      )}
                      {(isOwner || me) && (
                        <button
                          type="button"
                          onClick={() => remove.mutate(member)}
                          disabled={remove.isPending}
                          aria-label={me ? 'Sair do espaço' : `Remover ${member.name}`}
                          title={me ? 'Sair do espaço' : 'Remover do espaço'}
                          className="btn-icon"
                        >
                          <Trash2 size={16} aria-hidden />
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </Panel>

            {invites.length > 0 && (
              <Panel title={`Convites pendentes (${invites.length})`} icon={Clock}>
                <ul className="divide-line -mx-1 divide-y">
                  {invites.map((invite) => (
                    <li key={invite.id} className="flex flex-wrap items-center gap-3 px-1 py-3">
                      <Mail size={18} aria-hidden className="text-muted shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{invite.email}</p>
                        <p className="text-muted text-sm">
                          {ROLE_LABELS[invite.role]} · vale até {new Date(invite.expires_at).toLocaleDateString('pt-BR')}
                        </p>
                      </div>
                      {isOwner && (
                        <button type="button" onClick={() => revoke.mutate(invite.id)} className="btn-quiet">
                          Cancelar
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        )}
      </QueryView>
    </div>
  )
}

function InviteForm({ workspace, onInvited }: { workspace: Workspace; onInvited: () => void }) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('editor')
  const invite = useMutation({
    mutationFn: () => inviteMember(workspace.id, email.trim(), role),
    onSuccess: (sent) => {
      toast(`Convite enviado para ${sent.email}.`)
      setEmail('')
      onInvited()
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (email.trim()) invite.mutate()
  }

  return (
    <form onSubmit={submit} className="card mb-6 p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <UserPlus size={18} aria-hidden className="text-accent" /> Convidar pessoa
      </h2>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="min-w-56 flex-1 flex flex-col gap-1.5">
          <span className="text-sm font-medium">E-mail</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            placeholder="pessoa@exemplo.com"
            autoCapitalize="none"
            spellCheck={false}
            className="field"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Papel</span>
          <select value={role} onChange={(event) => setRole(event.target.value as Role)} className="field w-auto">
            {ROLES.map((option) => (
              <option key={option} value={option}>{ROLE_LABELS[option]}</option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={invite.isPending || !email.trim()} className="btn-primary h-11">
          <Send size={16} aria-hidden />
          {invite.isPending ? 'Enviando…' : 'Enviar convite'}
        </button>
      </div>
      <p className="text-muted mt-2 text-sm">{ROLE_HELP[role]}.</p>
      {invite.error && <p role="alert" className="text-danger mt-2 text-sm">{invite.error.message}</p>}
    </form>
  )
}
