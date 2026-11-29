import type { BriefingFormData, Locale, ProjectTypeOption, TimelineOption } from '../types';

export const STUDIO_EMAIL = 'contato@kinelux.com.br';

const PROJECT_TYPE_LABELS: Record<ProjectTypeOption, { pt: string; en: string }> = {
  'commercial-3d': {
    pt: 'Publicidade / Packshot 3D / CGI',
    en: 'Commercial / 3D Packshot / CGI',
  },
  'vfx-film': {
    pt: 'VFX / Pos-producao de Filme ou Serie',
    en: 'VFX / Film or Series Post-Production',
  },
  'event-atmos': {
    pt: 'Vinheta / Evento / Dolby Atmos / DCP',
    en: 'Title Sequence / Event / Dolby Atmos / DCP',
  },
  'inhouse-collab': {
    pt: 'Coproducao / Direcao Criativa',
    en: 'Co-production / Creative Direction',
  },
};

const TIMELINE_LABELS: Record<TimelineOption, { pt: string; en: string }> = {
  urgent: { pt: 'Urgente (ate 2 semanas)', en: 'Urgent (within 2 weeks)' },
  'this-month': { pt: 'Este mes', en: 'This month' },
  quarter: { pt: 'Proximos 2 a 3 meses', en: 'Next 2 to 3 months' },
  bidding: { pt: 'Em orcamento / concorrencia', en: 'Bidding / quoting stage' },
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
    lines.push(`${isPt ? 'Referencia / Roteiro' : 'Reference / Script'}: ${data.referenceUrl.trim()}`);
  }
  if (data.notes.trim()) {
    lines.push('', isPt ? 'Escopo / Observacoes:' : 'Scope / Notes:', data.notes.trim());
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

export function isBriefingValid(data: BriefingFormData): boolean {
  return data.name.trim().length >= 2 && data.contact.trim().length >= 5;
}
