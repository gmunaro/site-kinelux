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

/**
 * Evaluates OAuth access strictly:
 * 1. Email must be valid and verified by the OAuth provider.
 * 2. If a DB record exists and is inactive (active === false), access is ALWAYS denied (revoked).
 * 3. If a DB record exists and is active, access is granted with its DB role.
 * 4. Emergency bootstrap emails only apply when the DB has ZERO active owners.
 */
export function evaluateOAuthWhitelist(
  identity: OAuthIdentity,
  allDbRecords: WhitelistRecord[],
  bootstrapEmails: string[],
): WhitelistDecision {
  const email = normalizeEmail(identity.email);
  if (!isValidEmailFormat(email)) {
    return { allowed: false, email, reason: 'invalid_email' };
  }
  if (!identity.emailVerified) {
    return { allowed: false, email, reason: 'unverified_email' };
  }

  const dbMatch = allDbRecords.find((r) => normalizeEmail(r.email) === email);
  if (dbMatch) {
    if (!dbMatch.active) {
      return { allowed: false, email, reason: 'revoked' };
    }
    return {
      allowed: true,
      email,
      role: dbMatch.role,
      reason: 'db_whitelist_match',
    };
  }

  const hasActiveDbOwner = allDbRecords.some((r) => r.active && r.role === 'owner');
  if (!hasActiveDbOwner && bootstrapEmails.map(normalizeEmail).includes(email)) {
    return {
      allowed: true,
      email,
      role: 'owner',
      reason: 'bootstrap_emergency_match',
    };
  }

  return {
    allowed: false,
    email,
    reason: 'not_whitelisted',
  };
}

export function canUpsertWhitelistRecord(
  actor: { email: string; role: WhitelistRole },
  targetEmail: string,
  targetRole: WhitelistRole,
  allRecords: WhitelistRecord[],
): { ok: boolean; error?: string } {
  const actorEmail = normalizeEmail(actor.email);
  const target = normalizeEmail(targetEmail);

  if (actor.role === 'viewer') {
    return { ok: false, error: 'Permissão insuficiente.' };
  }
  if (target === actorEmail) {
    return { ok: false, error: 'Você não pode alterar seu próprio registro.' };
  }
  const existing = allRecords.find((r) => normalizeEmail(r.email) === target);
  if (targetRole === 'owner' && actor.role !== 'owner') {
    return { ok: false, error: 'Apenas owners podem conceder o papel owner.' };
  }
  if (existing && existing.role === 'owner' && actor.role !== 'owner') {
    return { ok: false, error: 'Apenas owners podem modificar um owner.' };
  }
  return { ok: true };
}

export function canRemoveWhitelistRecord(
  targetEmail: string,
  actor: { email: string; role: WhitelistRole },
  allRecords: WhitelistRecord[],
): { ok: boolean; error?: string } {
  const target = normalizeEmail(targetEmail);
  const actorEmail = normalizeEmail(actor.email);

  if (actor.role === 'viewer') {
    return { ok: false, error: 'Permissão insuficiente.' };
  }
  if (target === actorEmail) {
    return { ok: false, error: 'Você não pode remover seu próprio acesso.' };
  }
  const existing = allRecords.find((r) => normalizeEmail(r.email) === target && r.active);
  if (!existing) {
    return { ok: false, error: 'Email não encontrado na whitelist.' };
  }
  if (existing.role === 'owner' && actor.role !== 'owner') {
    return { ok: false, error: 'Apenas owners podem remover outro owner.' };
  }
  const activeOwners = allRecords.filter((r) => r.active && r.role === 'owner');
  if (existing.role === 'owner' && activeOwners.length <= 1) {
    return { ok: false, error: 'Não é possível remover o último owner ativo.' };
  }
  return { ok: true };
}
