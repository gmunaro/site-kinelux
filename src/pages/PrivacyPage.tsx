import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import type { Locale } from '../types';
import { isAnalyticsOptedOut, setAnalyticsOptOut } from '../lib/analytics';
import { STUDIO_EMAIL } from '../lib/briefing';

interface PrivacyPageProps {
  locale: Locale;
}

export default function PrivacyPage({ locale }: PrivacyPageProps) {
  const [optedOut, setOptedOut] = useState(() => isAnalyticsOptedOut());
  const isPt = locale === 'pt';

  const toggleOptOut = () => {
    const next = !optedOut;
    setAnalyticsOptOut(next);
    setOptedOut(next);
  };

  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen bg-[#070709] pb-24 pt-28 sm:pt-32"
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-10">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7A828]">
          {isPt ? 'PRIVACIDADE & LGPD' : 'PRIVACY POLICY'}
        </p>
        <h1 className="mt-2 font-display text-[clamp(2.5rem,5.5vw,4.6rem)] font-semibold uppercase leading-[0.95] tracking-tight text-[#F5F3EE]">
          {isPt ? 'TRANSPARÊNCIA DE DADOS' : 'DATA TRANSPARENCY'}
        </h1>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#D2CFC7] sm:text-base">
          <p>
            {isPt
              ? 'A Kinelux Studios coleta eventos pseudonimizados de navegação próprios (páginas visitadas, idioma, tipo de tela, origem do acesso e interações com vídeos ou mini-briefing, identificados por IDs aleatórios de sessão/navegador) sem anúncios, sem pixels de retargeting e sem venda de dados a terceiros.'
              : 'Kinelux Studios collects first-party pseudonymized usage events (pages viewed, language, device class, referrer and interactions with videos or briefs, keyed by random browser/session IDs) without ads, retargeting pixels or third-party data sharing.'}
          </p>
          <p>
            {isPt
              ? 'Os dados enviados voluntariamente no mini-briefing (nome, empresa, contato e resumo do projeto) são usados exclusivamente para responder solicitações comerciais de orçamento. Você pode solicitar exclusão a qualquer momento pelo email '
              : 'Information submitted in the project brief form (name, company, contact and scope notes) is used exclusively to reply to commercial inquiries. You can request deletion at any time by emailing '}
            <a href={`mailto:${STUDIO_EMAIL}`} className="text-[#F7A828] underline">
              {STUDIO_EMAIL}
            </a>
            .
          </p>
          <p>
            {isPt
              ? 'Terceiros e retenção: o site utiliza Cloudflare Workers e D1 para armazenar eventos pseudonimizados (retidos por até 12 meses), leads comerciais (mantidos durante o atendimento comercial ou até pedido de exclusão) e logs de auditoria administrativa (restritos à equipe autorizada); vídeos incorporados são servidos por Vimeo (dnt=1) e YouTube (youtube-nocookie.com); fontes tipográficas são carregadas via Google Fonts.'
              : 'Third parties & retention: this site uses Cloudflare Workers and D1 to store pseudonymized events (retained up to 12 months), commercial briefs (kept for commercial follow-up or until deletion is requested) and restricted admin audit logs; embedded reels are served by Vimeo (dnt=1) and YouTube (youtube-nocookie.com); fonts are loaded via Google Fonts.'}
          </p>
        </div>

        <div className="mt-10 rounded-[2px] border border-white/12 bg-[#0F1014] p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#F7A828]" />
            <h2 className="font-display text-2xl font-semibold uppercase text-[#F5F3EE]">
              {isPt ? 'Preferência de telemetria neste navegador' : 'Telemetry preference in this browser'}
            </h2>
          </div>
          <p className="mt-2 text-xs text-[#B8B5AD] sm:text-sm">
            {optedOut
              ? isPt
                ? 'A coleta de métricas está desativada neste navegador.'
                : 'First-party analytics collection is currently disabled in this browser.'
              : isPt
                ? 'A coleta de métricas agregadas está ativa. Você pode desativá-la com um clique.'
                : 'Aggregated first-party analytics is active. You can opt out in one click.'}
          </p>
          <button
            type="button"
            onClick={toggleOptOut}
            className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center rounded-[2px] border border-white/20 bg-[#16181F] px-5 font-mono text-xs uppercase tracking-[0.12em] text-[#F5F3EE] hover:border-[#F7A828] hover:text-[#F7A828]"
          >
            {optedOut
              ? isPt
                ? 'Reativar métricas anônimas'
                : 'Re-enable anonymous metrics'
              : isPt
                ? 'Desativar métricas neste navegador'
                : 'Opt out in this browser'}
          </button>
        </div>
      </div>
    </motion.main>
  );
}
