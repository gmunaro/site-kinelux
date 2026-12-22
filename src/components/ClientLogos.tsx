import type { ClientLogo } from '../types';
import { assetUrl } from '../lib/assets';

interface ClientLogosProps {
  clients: ClientLogo[];
  className?: string;
}

/**
 * One-color client marks on a plain grid. Every file shares one canvas size with the mark already
 * balanced inside it, so they all take the same box.
 */
export function ClientLogos({ clients, className = '' }: ClientLogosProps) {
  return (
    <ul className={`grid items-center justify-items-center gap-x-5 gap-y-6 sm:gap-x-8 sm:gap-y-8 ${className}`}>
      {clients.map((client) => (
        <li key={client.id} className="flex w-full items-center justify-center">
          {client.logo ? (
            <img
              src={assetUrl(client.logo)}
              alt={client.name}
              width={600}
              height={250}
              loading="lazy"
              className="h-auto w-full max-w-[11rem] opacity-85"
            />
          ) : (
            <span className="text-lg font-semibold text-ink/80">{client.name}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
