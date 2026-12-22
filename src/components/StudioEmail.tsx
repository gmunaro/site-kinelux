import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { Locale } from '../types';
import { getCopy } from '../data/i18n';
import { STUDIO_EMAIL } from '../lib/briefing';

interface StudioEmailProps {
  locale: Locale;
  onCopy?: () => void;
  className?: string;
}

/** The studio address as a mailto link, with a copy button beside it. */
export function StudioEmail({ locale, onCopy, className = '' }: StudioEmailProps) {
  const copy = getCopy(locale);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(STUDIO_EMAIL);
      setCopied(true);
      onCopy?.();
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // Clipboard blocked: the address is still on screen to select
    }
  };

  return (
    <div className={`flex flex-wrap items-center gap-x-1 ${className}`}>
      <a href={`mailto:${STUDIO_EMAIL}`} className="text-link break-all">
        {STUDIO_EMAIL}
      </a>
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label={copy.conversion.copyEmail}
        className="inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2 text-ink/80 hover:text-ink"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        <span role="status" className="text-[0.9375rem]">
          {copied ? copy.conversion.emailCopied : ''}
        </span>
      </button>
    </div>
  );
}
