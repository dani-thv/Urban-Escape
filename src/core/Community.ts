import { getNightmareBestDistance } from '@config/NightmareConfig';
import { PlayerProfile } from '@systems/progression/PlayerProfile';
import { SaveService } from './SaveService';
import type { CommunitySnapshot, PublicProfile } from './CommunityTypes';

export const BEST_DISTANCE_KEY = 'urbanEscape.bestDistance';
const endpoint = '/api/community';

let token = '';
let visit = '';
let sent = '';
let pending = false;
let sending = false;
let timer = 0;
let failures = 0;
let updateListener: (() => void) | undefined;

function publicProfile(): PublicProfile | null {
  const normal = Number(SaveService.get(BEST_DISTANCE_KEY, '0')) || 0;
  const nightmare = getNightmareBestDistance();
  if (Math.max(normal, nightmare) <= 0) return null;
  return { appearance: PlayerProfile.getAppearance(), stats: PlayerProfile.getStats(), normal, nightmare };
}

export function publishCommunityProfile(delay = 350) {
  if (!token) return;
  pending = true;
  window.clearTimeout(timer);
  timer = window.setTimeout(sync, delay);
}

async function sync() {
  if (sending || !pending) return;
  pending = false;
  const body = JSON.stringify({ token, visit, profile: publicProfile() });
  if (body === sent) return;
  sending = true;
  try {
    const response = await fetch(endpoint, {
      method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true
    });
    if (!response.ok) throw new Error('Community update unavailable');
    failures = 0;
    sent = body;
    updateListener?.();
  } catch {
    failures++;
    if (failures <= 4) publishCommunityProfile(2 ** failures * 1000);
  } finally {
    sending = false;
    if (pending && failures === 0) publishCommunityProfile();
  }
}

export function startCommunity() {
  if (!crypto.randomUUID) return;
  visit = crypto.randomUUID();
  token = SaveService.get('urbanEscape.communityToken', '') || crypto.randomUUID();
  SaveService.set('urbanEscape.communityToken', token);
  PlayerProfile.onAppearanceChanged(publishCommunityProfile);
  window.addEventListener('online', () => publishCommunityProfile(0));
  publishCommunityProfile(0);
}

export function onCommunityPublished(listener?: () => void) {
  updateListener = listener;
}

export async function readCommunity(player?: string, signal?: AbortSignal): Promise<CommunitySnapshot> {
  const response = await fetch(player ? `${endpoint}?player=${encodeURIComponent(player)}` : endpoint, { signal });
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Community unavailable');
  }
  return response.json();
}
