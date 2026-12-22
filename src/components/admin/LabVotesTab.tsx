import { fetchLabVotes } from '../../lib/adminApi';
import { cleanMeta } from '../../lib/eventMeta';
import { dateTime } from './format';
import { AsyncView, Empty, useAsync } from './ui';

const DIRECTIONS: Record<string, string> = {
  A: 'A, sala de composição',
  B: 'B, cinema fluido 3D',
  C: 'C, galeria editorial',
  hybrid: 'Híbrido',
};

export function LabVotesTab({ refreshKey }: { refreshKey: number }) {
  const state = useAsync(fetchLabVotes, refreshKey);
  return (
    <>
      <h1 className="display display-lg">Votos do lab</h1>
      <p className="lead mt-3">Respostas da votação de direção criativa em /lab. Mostra as 50 últimas.</p>
      <AsyncView state={state}>
        {(votes) =>
          votes.length === 0 ? (
            <Empty>Ninguém votou ainda.</Empty>
          ) : (
            <ul className="mt-6 divide-y divide-line border-y border-line">
              {votes.map((vote) => (
                <li key={vote.id} className="grid gap-x-10 gap-y-2 py-5 lg:grid-cols-[1fr_1.6fr]">
                  <div className="min-w-0">
                    <h2 className="break-words text-lg font-semibold leading-snug text-ink">
                      {vote.voterName}
                    </h2>
                    <p className="text-ink">
                      {DIRECTIONS[vote.favoriteDirection] ?? vote.favoriteDirection}
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      {dateTime(vote.createdAt)} · {vote.id}
                    </p>
                  </div>
                  <dl className="min-w-0 space-y-1.5 text-body">
                    {(
                      [
                        [
                          'Notas',
                          ['A', 'B', 'C']
                            .map((key) => `${key} ${String(cleanMeta(vote.ratings)[key] ?? '-')}`)
                            .join(', '),
                        ],
                        ['Efeitos', vote.selectedEffects.map(String).join(', ')],
                        ['Player', vote.playerPreference],
                        ['Paleta', vote.palettePreference],
                        ['Tirar', vote.removeNotes],
                        ['Referências', vote.referencesNotes],
                        ['Observações', vote.generalNotes],
                      ] as const
                    )
                      .filter(([, value]) => value)
                      .map(([label, value]) => (
                        <div key={label} className="break-words">
                          <dt className="inline text-muted">{label}: </dt>
                          <dd className="inline whitespace-pre-line">{value}</dd>
                        </div>
                      ))}
                  </dl>
                </li>
              ))}
            </ul>
          )
        }
      </AsyncView>
    </>
  );
}
