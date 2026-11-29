import type { BriefingFormData, Locale, ProjectTypeOption, TimelineOption } from '../types';
import { ANALYTICS_API_BASE } from './analytics';

export const STUDIO_EMAIL = 'contato@kinelux.com.br';
export const STUDIO_WHATSAPP =
  ((import.meta.env.VITE_STUDIO_WHATSAPP as string | undefined) || '').replace(/\D/g, '');

const PROJECT_TYPE_LABELS: Record<ProjectTypeOption, { pt: string; en: string }> = {
  'commercial-3d': {
    pt: 'Publicidade / Packshot 3D / CGI',
    en: 'Commercial / 3D Packshot / CGI',
  },
  'vfx-film': {
    pt: 'VFX / Pós-produção de Filme ou Série',
    en: 'VFX / Film or Series Post-Production',
  },
  'event-atmos': {
    pt: 'Vinheta / Evento / Dolby Atmos / DCP',
    en: 'Title Sequence / Event / Dolby Atmos / DCP',
  },
  'inhouse-collab': {
    pt: 'Coprodução / Direção Criativa',
    en: 'Co-production / Creative Direction',
  },
};

const TIMELINE_LABELS: Record<TimelineOption, { pt: string; en: string }> = {
  urgent: { pt: 'Urgente (até 2 semanas)', en: 'Urgent (within 2 weeks)' },
  'this-month': { pt: 'Este mês', en: 'This month' },
  quarter: { pt: 'Próximos 2 a 3 meses', en: 'Next 2 to 3 months' },
  bidding: { pt: 'Em orçamento / concorrência', en: 'Bidding / quoting stage' },
};

export function getProjectTypeLabel(option: ProjectTypeOption, locale: Locale): string {
  return PROJECT_TYPE_LABELS[option][locale];
}

export function getTimelineLabel(option: TimelineOption, locale: Locale): string {
  return TIMELINE_LABELS[option][locale];
}

export function formatBriefingSummary(data: BriefingFormData, locale: Locale): string {
  const isPt = locale === 'pt';
  const lines = [
    isPt ? 'Novo briefing via site Kinelux Studios' : 'New project brief via Kinelux Studios website',
    '',
    `${isPt ? 'Tipo de projeto' : 'Project type'}: ${getProjectTypeLabel(data.projectType, locale)}`,
    `${isPt ? 'Prazo estimado' : 'Estimated timeline'}: ${getTimelineLabel(data.timeline, locale)}`,
    `${isPt ? 'Nome' : 'Name'}: ${data.name.trim() || '-'}`,
    `${isPt ? 'Empresa / Produtora' : 'Company / Agency'}: ${data.company.trim() || '-'}`,
    `${isPt ? 'Contato (Email ou WhatsApp)' : 'Contact (Email or Phone)'}: ${data.contact.trim() || '-'}`,
  ];

  if (data.referenceUrl.trim()) {
    lines.push(`${isPt ? 'Referência / Roteiro' : 'Reference / Script'}: ${data.referenceUrl.trim()}`);
  }
  if (data.notes.trim()) {
    lines.push('', isPt ? 'Escopo / Observações:' : 'Scope / Notes:', data.notes.trim());
  }

  return lines.join('\n');
}

export function buildMailtoHref(data: BriefingFormData, locale: Locale): string {
  const prefix = locale === 'pt' ? '[Briefing]' : '[Project Brief]';
  const companyPart = data.company.trim() ? ` - ${data.company.trim()}` : '';
  const subject = `${prefix} ${getProjectTypeLabel(data.projectType, locale)}${companyPart}`;
  const body = formatBriefingSummary(data, locale);
  return `mailto:${STUDIO_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildWhatsappHref(
  data: BriefingFormData,
  locale: Locale,
  phoneDigits = STUDIO_WHATSAPP,
): string | null {
  const cleanPhone = phoneDigits.replace(/\D/g, '');
  if (cleanPhone.length < 10) return null;
  const text = formatBriefingSummary(data, locale);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}

export function isBriefingValid(data: BriefingFormData): boolean {
  return data.name.trim().length >= 2 && data.contact.trim().length >= 5;
}

export interface SubmitBriefingResult {
  ok: boolean;
  id?: string;
  notified?: boolean;
  reason?: 'api_unconfigured' | 'rate_limited' | 'invalid_fields' | 'network_error';
}

export async function submitBriefingLead(
  data: BriefingFormData,
  locale: Locale,
  sourcePath: string,
  honeypot = '',
): Promise<SubmitBriefingResult> {
  if (!ANALYTICS_API_BASE) {
    return { ok: false, reason: 'api_unconfigured' };
  }
  const res = await fetch(`${ANALYTICS_API_BASE}/api/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ ...data, locale, sourcePath, website: honeypot }),
  });
  if (res.status === 429) {
    return { ok: false, reason: 'rate_limited' };
  }
  if (res.status === 400) {
    return { ok: false, reason: 'invalid_fields' };
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as { ok: boolean; id?: string; notified?: boolean };
}
