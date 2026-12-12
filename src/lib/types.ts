// Shapes shared across the app. The analysis schema is also what the API returns.
import type { z } from 'zod';
import type { analysisSchema } from './analysisSchema.js';

export const PLATFORMS = [
  'instagram', 'whatsapp', 'tiktok', 'snapchat', 'facebook', 'x', 'telegram',
  'discord', 'email', 'sms', 'dating_app', 'gaming', 'in_person', 'other',
] as const;
export type Platform = (typeof PLATFORMS)[number];

export const CATEGORIES = [
  'threat', 'sexual_harassment', 'image_based_abuse', 'sextortion', 'doxxing', 'stalking',
  'impersonation', 'hate_speech', 'insult', 'coercive_control', 'unwanted_contact', 'scam',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const RISK_FLAGS = [
  'threat_to_life', 'mentions_weapon', 'mentions_location', 'knows_personal_info',
  'threat_to_share_images', 'demands_or_ultimatum', 'targets_family_or_friends',
  'encourages_self_harm', 'new_account_or_ban_evasion', 'repeated_contact',
] as const;
export type RiskFlag = (typeof RISK_FLAGS)[number];

export type AnalysisCore = z.infer<typeof analysisSchema>;

export interface Analysis extends AnalysisCore {
  source: 'ai' | 'local' | 'demo';
  model?: string;
  analyzedAt: string;
  locale: string;
}

export type ItemKind = 'message' | 'screenshot' | 'link' | 'note';

/** What the seal fingerprints. Notes and the analysis stay editable, so they are not part of it. */
export interface EvidenceContent {
  kind: ItemKind;
  platform: Platform;
  occurredAt: string;
  sender?: string;
  text?: string;
  url?: string;
  /** SHA-256 of the attached file's exact bytes. */
  fileHash?: string;
}

/** The record that is signed and timestamped. Links to the previous one by hash. */
export interface SealRecord {
  v: 1;
  index: number;
  savedAt: string;
  contentHash: string;
  prev: string;
}

export interface TimestampToken {
  tsa: string;
  token: string;
  genTime: string;
}

export interface Seal {
  record: SealRecord;
  sealHash: string;
  signature: string;
  timestamp?: TimestampToken;
}

export interface AttachedFile {
  name: string;
  mime: string;
  dataB64: string;
}

export interface EvidenceItem {
  id: string;
  content: EvidenceContent;
  file?: AttachedFile;
  note?: string;
  analysis?: Analysis;
  seal: Seal;
  /** A copy of the screenshot with parts hidden, for reports. Not sealed; the original is kept. */
  redacted?: { mime: string; dataB64: string };
  /** What she has done about it. Editable, so not sealed. */
  actions?: Partial<Record<CaseAction, string>>;
}

export const CASE_ACTIONS = ['reported_platform', 'blocked', 'reported_police', 'told_someone'] as const;
export type CaseAction = (typeof CASE_ACTIONS)[number];

export const GENESIS = '0'.repeat(64);
