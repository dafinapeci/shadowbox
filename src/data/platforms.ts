// Official help centres, where each platform explains how to report and block.
// Top-level pages only: deep links change often, these do not.
import type { Platform } from '../lib/types';

export const PLATFORM_HELP: Partial<Record<Platform, string>> = {
  instagram: 'https://help.instagram.com/',
  whatsapp: 'https://faq.whatsapp.com/',
  tiktok: 'https://support.tiktok.com/',
  snapchat: 'https://help.snapchat.com/',
  facebook: 'https://www.facebook.com/help/',
  x: 'https://help.x.com/',
  telegram: 'https://telegram.org/faq',
  discord: 'https://support.discord.com/',
};
