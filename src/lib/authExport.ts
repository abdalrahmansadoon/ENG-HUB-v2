/** يقرأ ملف `firebase auth:export users.json --format=json` ويحوّله إلى مستندات حسابات. */
export interface ImportedAccount { id: string; email: string; googleEmail: string; providers: string[]; firstSeen: number; lastSeen: number }
interface RawUser { localId?: string; email?: string; createdAt?: string | number; lastSignedInAt?: string | number; providerUserInfo?: { providerId?: string; email?: string }[] }

export function parseAuthExport(text: string): ImportedAccount[] {
  let raw: { users?: RawUser[] };
  try { raw = JSON.parse(text); } catch { return []; }
  const out: ImportedAccount[] = [];
  for (const u of raw.users ?? []) {
    if (!u.localId || !u.email) continue;
    const info = u.providerUserInfo ?? [];
    const providers = [...new Set(info.map((p) => p.providerId ?? '').filter((p) => p === 'password' || p === 'google.com'))];
    const created = Number(u.createdAt) || 0;
    out.push({
      id: u.localId, email: u.email.slice(0, 200), providers,
      googleEmail: (info.find((p) => p.providerId === 'google.com')?.email ?? '').slice(0, 200),
      firstSeen: created, lastSeen: Number(u.lastSignedInAt) || created,
    });
  }
  return out;
}
