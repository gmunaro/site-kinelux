import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { LabVotesTab } from '../admin/LabVotesTab';
import { eventLabel } from '../admin/format';
import { cleanMeta, EVENT_META_MAX_CHARS } from '../../lib/eventMeta';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// String() throws on this object
const poison = { toString: 1, valueOf: 1 };

vi.mock('../../lib/adminApi', async (original) => ({
  ...(await original<typeof import('../../lib/adminApi')>()),
  fetchLabVotes: async () => [
    {
      id: 'LAB-1',
      voterName: 'Ana',
      favoriteDirection: 'A',
      ratings: { A: poison, B: 5 },
      selectedEffects: [],
      playerPreference: '',
      palettePreference: '',
      removeNotes: '',
      referencesNotes: '',
      generalNotes: '',
      createdAt: '2026-12-22T00:00:00.000Z',
    },
  ],
}));

it('shows events and votes whose details are objects', async () => {
  expect(eventLabel('video_play', '/projetos', { title: poison })).toBe('Assistiu a /projetos');
  expect(eventLabel('scroll_depth', '/', { percent: 50 })).toBe('Rolou até 50% da página');
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () => root.render(<LabVotesTab refreshKey={0} />));
  expect(host.textContent).toContain('A -, B 5, C -');
  act(() => root.unmount());
});

it('limits the size of event details and always leaves valid JSON', () => {
  expect(cleanMeta({ title: 'a'.repeat(900) }).title).toHaveLength(200);
  const many = Object.fromEntries(
    Array.from({ length: 500 }, (_, i) => [`key${i}`, '"'.repeat(200)]),
  );
  const size = JSON.stringify(cleanMeta(many)).length;
  expect(size).toBeGreaterThan(300);
  expect(size).toBeLessThanOrEqual(EVENT_META_MAX_CHARS);
  expect(cleanMeta({ ['k'.repeat(41)]: 1, bad: Infinity, fine: 0 })).toEqual({ fine: 0 });
  for (const raw of [null, undefined, 'text', 3, [1]]) expect(cleanMeta(raw)).toEqual({});
});
