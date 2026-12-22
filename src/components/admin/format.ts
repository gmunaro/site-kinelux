import type { VisitorOrigin } from '../../lib/adminApi';
import { cleanMeta } from '../../lib/eventMeta';

const countries = new Intl.DisplayNames(['pt-BR'], { type: 'region' });

function countryName(code: string): string {
  try {
    return countries.of(code) ?? code;
  } catch {
    return code;
  }
}

/** "São Paulo, Brasil", "Campinas, São Paulo, Brasil" or a plain statement that it is unknown. */
export function placeLabel(place: Pick<VisitorOrigin, 'city' | 'region' | 'country'>): string {
  const parts = [
    place.city,
    place.region !== place.city ? place.region : null,
    place.country ? countryName(place.country) : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Lugar não registrado';
}

export function systemLabel(origin: Pick<VisitorOrigin, 'browser' | 'os'>): string {
  return [origin.browser, origin.os].filter(Boolean).join(', ') || 'Navegador não registrado';
}

/** "22 dez, 00:21", with the year only when it is not the current one. */
export function dateTime(iso: string): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const year = date.getFullYear() === new Date().getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${dayAndMonth(date)}${year}, ${time}`;
}

function dayAndMonth(date: Date): string {
  const month = date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return `${date.getDate()} ${month}`;
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR');
}

/** For day keys such as 2026-12-21, which carry no time zone. */
export function dayLabel(day: string): string {
  return dayAndMonth(new Date(`${day}T12:00:00`));
}

export function duration(fromIso: string, toIso: string): string {
  const seconds = Math.max(0, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString('pt-BR')} ${count === 1 ? one : many}`;
}

export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

const DEVICES: Record<string, string> = {
  mobile: 'Celular',
  tablet: 'Tablet',
  desktop: 'Computador',
};

export function deviceLabel(device: string): string {
  return DEVICES[device] ?? device;
}

export function sourceLabel(source: string): string {
  if (source === 'direct') return 'Acesso direto';
  if (source === 'internal') return 'O próprio site';
  return source;
}

/** What the visitor did, in plain words. `meta` comes from the visitor's browser: show it as text. */
export function eventLabel(
  event: string,
  path: string,
  meta: Record<string, unknown> | undefined,
): string {
  const safe = cleanMeta(meta);
  const detail = (key: string) => String(safe[key] ?? '');
  switch (event) {
    case 'page_view':
      return `Abriu ${path}`;
    case 'showreel_play':
      return 'Assistiu ao showreel';
    case 'video_play':
      return `Assistiu a ${detail('title') || path}`;
    case 'project_open':
      return `Abriu o case ${detail('title') || detail('slug') || path}`;
    case 'packshot_open':
      return 'Abriu um packshot';
    case 'filter_change':
      return `Filtrou os projetos: ${detail('filter')}`;
    case 'breakdown_interact':
      return 'Viu como o filme foi feito';
    case 'briefing_open':
      return 'Abriu o pedido de orçamento';
    case 'briefing_submit':
      return 'Enviou o pedido de orçamento';
    case 'briefing_copy':
      return 'Copiou o pedido de orçamento';
    case 'email_copy':
      return 'Copiou o email do estúdio';
    case 'outbound_click':
      return `Saiu por um link: ${detail('label')}`;
    case 'locale_change':
      return `Trocou o idioma para ${detail('to').toUpperCase()}`;
    case 'scroll_depth':
      return `Rolou até ${detail('percent')}% da página`;
    default:
      return event;
  }
}
