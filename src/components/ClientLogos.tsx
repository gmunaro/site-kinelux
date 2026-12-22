import type { ClientLogo } from '../types';
import { assetUrl } from '../lib/assets';

interface ClientLogosProps {
  clients: ClientLogo[];
  className?: string;
}

/** One-color client marks on a plain grid. */
export function ClientLogos({ clients, className = '' }: ClientLogosProps) {
  return (
    <ul className={`grid items-center justify-items-center gap-x-6 gap-y-9 sm:gap-x-10 sm:gap-y-12 ${className}`}>
      {clients.map((client) => (
        <li key={client.id} className="flex h-10 w-full items-center justify-center sm:h-12">
          {client.logo ? (
            <img
              src={assetUrl(client.logo)}
              alt={client.name}
              loading="lazy"
              className="max-h-full max-w-[min(100%,8.5rem)] object-contain opacity-80"
            />
          ) : (
            <span className="text-lg font-semibold text-ink/80">{client.name}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
