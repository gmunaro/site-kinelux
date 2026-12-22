import { useCallback, useState } from 'react';
import { fetchAnalyticsSummary } from '../../lib/adminApi';
import { dateTime } from './format';
import { AsyncView, Empty, Pager, useAsync } from './ui';

const PER_PAGE = 50;

export function LeadsTab({ refreshKey }: { refreshKey: number }) {
  const [page, setPage] = useState(1);
  const load = useCallback(() => fetchAnalyticsSummary(30, page, PER_PAGE), [page]);
  const state = useAsync(load, refreshKey);

  return (
    <>
      <h1 className="display display-lg">Leads</h1>
      <p className="lead mt-3">Pedidos de orçamento enviados pelo site, do mais novo ao mais antigo.</p>
      <AsyncView state={state}>
        {(summary) => {
          const leads = summary.leads ?? [];
          if (summary.leadsRedacted) {
            return <Empty>O perfil viewer não vê os dados de contato dos leads.</Empty>;
          }
          if (leads.length === 0) return <Empty>Nenhum pedido de orçamento recebido ainda.</Empty>;
          return (
            <div className="mt-6">
              <p className="text-body">{summary.leadsTotal ?? leads.length} no total</p>
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {leads.map((lead) => (
                  <li key={lead.id} className="grid gap-x-10 gap-y-2 py-5 lg:grid-cols-[1fr_1.6fr]">
                    <div className="min-w-0">
                      <h2 className="break-words text-lg font-semibold leading-snug text-ink">
                        {lead.name}
                        {lead.company && `, ${lead.company}`}
                      </h2>
                      <p className="break-all text-ink">{lead.contact}</p>
                      <p className="mt-1 text-sm text-muted">
                        {dateTime(lead.createdAt)} · {lead.id}
                      </p>
                    </div>
                    <div className="min-w-0 text-body">
                      <p>
                        {lead.projectType}, {lead.timeline}. Enviado de {lead.sourcePath} em{' '}
                        {lead.locale.toUpperCase()}.
                      </p>
                      {lead.notes && (
                        <p className="mt-2 whitespace-pre-line break-words">{lead.notes}</p>
                      )}
                      {lead.referenceUrl && (
                        <p className="mt-2 break-all">
                          Referência:{' '}
                          {/^https?:\/\//i.test(lead.referenceUrl) ? (
                            <a
                              href={lead.referenceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-ink underline underline-offset-4"
                            >
                              {lead.referenceUrl}
                            </a>
                          ) : (
                            lead.referenceUrl
                          )}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <Pager
                page={page}
                pages={Math.ceil((summary.leadsTotal ?? 0) / PER_PAGE)}
                disabled={state.loading}
                onChange={setPage}
              />
            </div>
          );
        }}
      </AsyncView>
    </>
  );
}
