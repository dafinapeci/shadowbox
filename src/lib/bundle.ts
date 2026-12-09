// The portable evidence file (.shadowbox.json) and the checks the public verifier runs.
import { z } from 'zod';
import { canonicalJson } from './canonical';
import { hashCanonical, keyFingerprint, sha256Hex, verifyBytes } from './crypto';
import { fromB64 } from './encoding';
import { recordBytes } from './seal';
import { checkTimestamp } from './tsp';
import { GENESIS, PLATFORMS, type EvidenceItem, type SealRecord } from './types';

export const BUNDLE_FORMAT = 'shadowbox-evidence';

const contentSchema = z.object({
  kind: z.enum(['message', 'screenshot', 'link', 'note']),
  platform: z.enum(PLATFORMS),
  occurredAt: z.string(),
  sender: z.string().optional(),
  text: z.string().optional(),
  url: z.string().optional(),
  fileHash: z.string().optional(),
});

const bundleItemSchema = z.object({
  record: z.object({
    v: z.literal(1),
    index: z.number().int().min(0),
    savedAt: z.string(),
    contentHash: z.string().regex(/^[0-9a-f]{64}$/),
    prev: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  sealHash: z.string().regex(/^[0-9a-f]{64}$/),
  signature: z.string(),
  timestamp: z.object({ tsa: z.string(), token: z.string(), genTime: z.string() }).optional(),
  content: contentSchema.optional(),
  file: z.object({ name: z.string(), mime: z.string(), dataB64: z.string() }).optional(),
});

export const bundleSchema = z.object({
  format: z.literal(BUNDLE_FORMAT),
  v: z.literal(1),
  exportedAt: z.string(),
  publicKey: z.object({ kty: z.literal('EC'), crv: z.literal('P-256'), x: z.string(), y: z.string() }),
  keyFingerprint: z.string(),
  includesContent: z.boolean(),
  items: z.array(bundleItemSchema).min(1),
});
export type Bundle = z.infer<typeof bundleSchema>;
export type BundleItem = z.infer<typeof bundleItemSchema>;

/**
 * The whole chain is always exported so it verifies without gaps. Items left out of a report
 * (`selected`) are exported as fingerprints only.
 */
export async function buildBundle(items: EvidenceItem[], publicJwk: JsonWebKey, includeContent: boolean, selected?: Set<string>): Promise<Bundle> {
  const sorted = [...items].sort((a, b) => a.seal.record.index - b.seal.record.index);
  return {
    format: BUNDLE_FORMAT,
    v: 1,
    exportedAt: new Date().toISOString(),
    publicKey: { kty: 'EC', crv: 'P-256', x: publicJwk.x!, y: publicJwk.y! },
    keyFingerprint: await keyFingerprint(publicJwk),
    includesContent: includeContent,
    items: sorted.map((it) => ({
      record: it.seal.record,
      sealHash: it.seal.sealHash,
      signature: it.seal.signature,
      timestamp: it.seal.timestamp,
      ...(includeContent && (!selected || selected.has(it.id)) ? { content: it.content, file: it.file } : {}),
    })),
  };
}

// ---- Verification ---------------------------------------------------------------

export type CheckStatus = 'pass' | 'fail' | 'warn' | 'skip';

export interface ItemReport {
  index: number;
  savedAt: string;
  content: CheckStatus; // content and file match their fingerprints
  file: CheckStatus;
  seal: CheckStatus; // record hash matches
  signature: CheckStatus;
  chain: CheckStatus; // links to the previous record
  timestamp: CheckStatus;
  timestampTime?: string;
  timestampAuthority?: string;
  /** Set when the item has no timestamp of its own but a later, chained item does. */
  coveredBy?: number;
  /** Human-readable reasons for any failure, as i18n keys. */
  problems: string[];
  item: BundleItem;
}

export interface BundleReport {
  ok: boolean;
  formatOk: boolean;
  formatError?: string;
  keyFingerprint?: string;
  keyFingerprintMatches?: boolean;
  items: ItemReport[];
}

export async function verifyBundle(raw: unknown, trustedPems: string[]): Promise<BundleReport> {
  const parsed = bundleSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, formatOk: false, formatError: parsed.error.issues[0]?.message ?? 'invalid', items: [] };
  }
  const bundle = parsed.data;
  const fingerprint = await keyFingerprint(bundle.publicKey);
  const reports: ItemReport[] = [];
  let prevHash = GENESIS;
  let prevIndex = -1;

  for (const item of bundle.items) {
    const problems: string[] = [];
    const record: SealRecord = item.record;
    const bytes = recordBytes(record);

    const seal: CheckStatus = (await sha256Hex(bytes)) === item.sealHash ? 'pass' : 'fail';
    if (seal === 'fail') problems.push('verify.problem.seal');

    const signature: CheckStatus = (await verifyBytes(bundle.publicKey, bytes, item.signature)) ? 'pass' : 'fail';
    if (signature === 'fail') problems.push('verify.problem.signature');

    let chain: CheckStatus = 'pass';
    if (record.index !== prevIndex + 1 || record.prev !== prevHash) {
      chain = 'fail';
      problems.push(record.index !== prevIndex + 1 ? 'verify.problem.gap' : 'verify.problem.chain');
    }
    prevHash = item.sealHash;
    prevIndex = record.index;

    let content: CheckStatus = 'skip';
    let file: CheckStatus = 'skip';
    if (item.content) {
      content = (await hashCanonical(item.content)) === record.contentHash ? 'pass' : 'fail';
      if (content === 'fail') problems.push('verify.problem.content');
      if (item.file) {
        const fileHash = await sha256Hex(fromB64(item.file.dataB64));
        file = fileHash === item.content.fileHash ? 'pass' : 'fail';
        if (file === 'fail') problems.push('verify.problem.file');
      }
    }

    let timestamp: CheckStatus = 'warn';
    let timestampTime: string | undefined;
    let timestampAuthority: string | undefined;
    if (item.timestamp) {
      try {
        const check = await checkTimestamp(item.timestamp.token, bytes, trustedPems);
        timestampTime = check.info.genTime;
        timestampAuthority = check.info.tsaName || item.timestamp.tsa;
        timestamp = check.imprintMatches && check.signatureValid ? 'pass' : 'fail';
        if (!check.imprintMatches) problems.push('verify.problem.tsImprint');
        else if (!check.signatureValid) problems.push('verify.problem.tsSignature');
      } catch {
        timestamp = 'fail';
        problems.push('verify.problem.tsUnreadable');
      }
    } else {
      problems.push('verify.problem.tsMissing');
    }

    reports.push({
      index: record.index,
      savedAt: record.savedAt,
      content,
      file,
      seal,
      signature,
      chain,
      timestamp,
      timestampTime,
      timestampAuthority,
      problems,
      item,
    });
  }

  // A timestamp on a record also proves every earlier record in an unbroken chain existed by then,
  // because each record contains the hash of the one before it.
  let cover: ItemReport | undefined;
  for (let i = reports.length - 1; i >= 0; i--) {
    const r = reports[i]!;
    const intact = r.seal === 'pass' && r.signature === 'pass' && r.chain === 'pass' && r.content !== 'fail' && r.file !== 'fail';
    if (r.timestamp === 'pass' && intact) {
      cover = r;
      continue;
    }
    if (r.timestamp === 'warn' && intact && cover) {
      r.timestamp = 'pass';
      r.coveredBy = cover.index;
      r.timestampTime = cover.timestampTime;
      r.timestampAuthority = cover.timestampAuthority;
      r.problems = r.problems.filter((p) => p !== 'verify.problem.tsMissing');
    }
    // The chain link from this record back to the previous one must hold for cover to pass further back.
    if (r.chain !== 'pass' || !intact) cover = undefined;
  }

  const ok = reports.every((r) => [r.content, r.file, r.seal, r.signature, r.chain, r.timestamp].every((s) => s !== 'fail'));
  return { ok, formatOk: true, keyFingerprint: fingerprint, keyFingerprintMatches: fingerprint === bundle.keyFingerprint, items: reports };
}

/** Finds which sealed item, if any, an original file belongs to. */
export async function matchFile(bundle: Bundle, bytes: Uint8Array<ArrayBuffer>): Promise<number | undefined> {
  const hash = await sha256Hex(bytes);
  const hit = bundle.items.find((i) => i.content?.fileHash === hash);
  return hit?.record.index;
}

export function bundleToText(bundle: Bundle): string {
  return JSON.stringify(bundle, null, 2);
}

export { canonicalJson };
