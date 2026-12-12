// The structured answer the AI must give. Kept apart from types.ts so zod stays out of the first page load.
import { z } from 'zod';
import { CATEGORIES, RISK_FLAGS } from './types.js';

export const analysisSchema = z.object({
  isAbusive: z.boolean(),
  categories: z.array(z.enum(CATEGORIES)),
  severity: z.number().int().min(0).max(5),
  riskFlags: z.array(z.enum(RISK_FLAGS)),
  urgent: z.boolean(),
  summary: z.string(),
  whyItMatters: z.string(),
  nextSteps: z.array(z.string()),
  platformReportReason: z.string(),
  legalNote: z.string(),
});
