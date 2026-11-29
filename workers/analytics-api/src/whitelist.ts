export type WhitelistRole = 'owner' | 'admin' | 'viewer';

export interface WhitelistRecord {
  email: string;
  displayName: string;
  role: WhitelistRole;
  active: boolean;
  addedBy: string;
  createdAt: string;
}

export interface OAuthIdentity {
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

export interface WhitelistDecision {
  allowed: boolean;
  email: string;
  role?: WhitelistRole;
  reason: string;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmailFormat(raw: string): boolean {
  const clean = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function parseBootstrapEmails(rawList: string | undefined): string[] {
  if (!rawList) return [];
  return [
    ...new Set(
      rawList
        .split(',')
        .map(normalizeEmail)
        .filter((e) => isValidEmailFormat(e)),
    ),
  ];
}

export function evaluateOAuthWhitelist(
  identity: OAuthIdentity,
  dbRecords: WhitelistRecord[],
  bootstrapEmails: string[],
): WhitelistDecision {
  const email = normalizeEmail(identity.email);
  if (!isValidEmailFormat(email)) {
    return { allowed: false, email, reason: 'invalid_email' };
  }
  if (!identity.emailVerified) {
    return { allowed: false, email, reason: 'unverified_email' };
  }

  const dbMatch = dbRecords.find((r) => normalizeEmail(r.email) === email && r.active);
  if (dbMatch) {
    return {
      allowed: true,
      email,
      role: dbMatch.role,
      reason: 'db_whitelist_match',
    };
  }

  if (bootstrapEmails.map(normalizeEmail).includes(email)) {
    return {
      allowed: true,
      email,
      role: 'owner',
      reason: 'bootstrap_whitelist_match',
    };
  }

  return {
    allowed: false,
    email,
    reason: 'not_whitelisted',
  };
}

export function canRemoveWhitelistRecord(
  targetEmail: string,
  actorEmail: string,
  records: WhitelistRecord[],
): { ok: boolean; error?: string } {
  const target = normalizeEmail(targetEmail);
  const actor = normalizeEmail(actorEmail);
  if (target === actor) {
    return { ok: false, error: 'Voce nao pode remover seu proprio acesso.' };
  }
  const existing = records.find((r) => normalizeEmail(r.email) === target && r.active);
  if (!existing) {
    return { ok: false, error: 'Email nao encontrado na whitelist.' };
  }
  const activeOwners = records.filter((r) => r.active && r.role === 'owner');
  if (existing.role === 'owner' && activeOwners.length <= 1) {
    return { ok: false, error: 'Nao e possivel remover o ultimo owner ativo.' };
  }
  return { ok: true };
}
