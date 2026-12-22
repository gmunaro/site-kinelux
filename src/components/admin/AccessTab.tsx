import { useState, type FormEvent } from 'react';
import {
  addWhitelistEntry,
  fetchWhitelistEntries,
  removeWhitelistEntry,
  type AdminUser,
  type WhitelistEntry,
  type WhitelistRole,
} from '../../lib/adminApi';
import { dateTime } from './format';
import { AsyncView, Empty, INPUT_CLASS, Section, useAsync } from './ui';

export function AccessTab({ user, refreshKey }: { user: AdminUser; refreshKey: number }) {
  const state = useAsync(fetchWhitelistEntries, refreshKey);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<WhitelistRole>('admin');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const canEdit = user.role !== 'viewer';

  /** Runs a whitelist change, says how it went and reloads the list and the audit log. */
  const change = async (action: () => Promise<WhitelistEntry[]>, done: string) => {
    setMessage(null);
    setSaving(true);
    try {
      await action();
      setMessage({ ok: true, text: done });
      state.reload();
      return true;
    } catch (error) {
      setMessage({
        ok: false,
        text: error instanceof Error ? error.message : 'Não foi possível salvar.',
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault();
    const saved = await change(
      () => addWhitelistEntry(email, name, role, user.email),
      `${email} já pode entrar no painel.`,
    );
    if (saved) {
      setEmail('');
      setName('');
    }
  };

  return (
    <>
      <h1 className="display display-lg">Acessos</h1>
      <p className="lead mt-3">
        Só entram no painel contas Google com email verificado que estejam na whitelist. Apenas um
        owner dá ou tira o papel de owner.
      </p>
      <AsyncView state={state}>
        {({ entries, audit }) => (
          <div className="mt-10 grid gap-x-14 gap-y-12 lg:grid-cols-[1.3fr_1fr]">
            <div className="min-w-0 space-y-12">
              <Section title="Whitelist">
                <p
                  role="status"
                  className={message ? `mt-3 ${message.ok ? 'text-ink' : 'text-[#F87171]'}` : ''}
                >
                  {message?.text}
                </p>
                <ul className="mt-2 divide-y divide-line">
                  {entries.map((entry) => (
                    <li
                      key={entry.email}
                      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3"
                    >
                      <div className="min-w-0">
                        <p className="break-all text-ink">{entry.email}</p>
                        <p className="break-words text-sm text-muted">
                          {entry.role} · {entry.displayName} · adicionado por {entry.addedBy}
                        </p>
                      </div>
                      {canEdit &&
                        entry.email !== user.email &&
                        (entry.role !== 'owner' || user.role === 'owner') && (
                          <button
                            type="button"
                            disabled={saving}
                            aria-label={`Remover ${entry.email}`}
                            onClick={() => {
                              if (!window.confirm(`Tirar o acesso de ${entry.email}?`)) return;
                              void change(
                                () => removeWhitelistEntry(entry.email),
                                `${entry.email} não entra mais no painel.`,
                              );
                            }}
                            className="btn btn-quiet btn-sm"
                          >
                            Remover
                          </button>
                        )}
                    </li>
                  ))}
                </ul>
              </Section>

              {canEdit && (
                <Section title="Autorizar email">
                  <form
                    onSubmit={(event) => void handleAdd(event)}
                    className="mt-4 grid gap-4 sm:grid-cols-2"
                  >
                    <label className="text-body sm:col-span-2">
                      Email da conta Google
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        className={`${INPUT_CLASS} mt-1.5`}
                      />
                    </label>
                    <label className="text-body">
                      Nome
                      <input
                        type="text"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        className={`${INPUT_CLASS} mt-1.5`}
                      />
                    </label>
                    <label className="text-body">
                      Papel
                      <select
                        value={role}
                        onChange={(event) => setRole(event.target.value as WhitelistRole)}
                        className={`${INPUT_CLASS} mt-1.5`}
                      >
                        <option value="admin">admin</option>
                        <option value="viewer">viewer (IP parcial, sem leads)</option>
                        {user.role === 'owner' && <option value="owner">owner</option>}
                      </select>
                    </label>
                    <button
                      type="submit"
                      disabled={saving}
                      className="btn btn-primary btn-sm w-fit"
                    >
                      Autorizar
                    </button>
                  </form>
                </Section>
              )}
            </div>

            <Section title="Auditoria" className="min-w-0">
              {!canEdit ? (
                <Empty>O perfil viewer não vê a auditoria.</Empty>
              ) : audit.length === 0 ? (
                <Empty>Nenhum login registrado ainda.</Empty>
              ) : (
                <ul className="mt-2 divide-y divide-line">
                  {audit.map((item) => (
                    <li key={item.id} className="py-3">
                      <p className="flex flex-wrap justify-between gap-x-4">
                        <span className="min-w-0 break-all text-ink">{item.email}</span>
                        <span className={item.allowed ? 'text-body' : 'text-[#F87171]'}>
                          {item.allowed ? 'Permitido' : 'Negado'}
                        </span>
                      </p>
                      <p className="break-all text-sm text-body">{item.reason}</p>
                      <p className="text-sm text-muted">
                        {item.provider} · {dateTime(item.timestamp)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        )}
      </AsyncView>
    </>
  );
}
