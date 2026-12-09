import { createHash } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import {
  BODY_TYPES, SKIN_TONES, TOP_STYLES, COAT_STYLES, SHIRT_COLORS, BOTTOM_STYLES,
  BOTTOM_COLORS, HAIR_STYLES, HAIR_COLORS, HEADGEAR_OPTIONS, sanitizeProfileName,
  type SurvivorAppearance
} from '../../src/systems/progression/SurvivorAppearance';
import type { PublicProfile, RankedPlayer } from '../../src/core/CommunityTypes';

interface Visitor {
  recent: string[];
  profile: PublicProfile | null;
}

interface Bucket {
  visits: number;
  visitors: Record<string, Visitor>;
}

const BUCKETS = ['0', '1', '2', '3'];
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const idPattern = /^[a-f0-9]{64}$/;
const catalog = {
  bodyType: BODY_TYPES, skinTone: SKIN_TONES, topStyle: TOP_STYLES, coatStyle: COAT_STYLES,
  shirtColor: SHIRT_COLORS, bottomStyle: BOTTOM_STYLES, bottomColor: BOTTOM_COLORS,
  hairStyle: HAIR_STYLES, hairColor: HAIR_COLORS, headgear: HEADGEAR_OPTIONS
};

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function parseProfile(value: unknown): PublicProfile | null {
  const profile = object(value);
  const input = object(profile.appearance);
  if (typeof input.name !== 'string') return null;
  const appearance: Record<string, string> = { name: sanitizeProfileName(input.name) };
  for (const [field, options] of Object.entries(catalog)) {
    const option = options.find(({ id }) => id === input[field]);
    if (!option) return null;
    appearance[field] = option.id;
  }
  const stats = object(profile.stats);
  const count = (value: unknown) => Number.isFinite(value)
    ? Math.max(0, Math.min(1_000_000_000, Math.floor(Number(value))))
    : 0;
  return {
    appearance: appearance as unknown as SurvivorAppearance,
    normal: count(profile.normal),
    nightmare: count(profile.nightmare),
    stats: {
      totalKills: count(stats.totalKills),
      bossesDefeated: count(stats.bossesDefeated),
      tunnelsEscaped: count(stats.tunnelsEscaped),
      shotsFired: count(stats.shotsFired),
      totalTimeSeconds: count(stats.totalTimeSeconds)
    }
  };
}

export default async function community(request: Request) {
  if (request.method !== 'GET' && request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });
  }
  const store = getStore({ name: 'community-v1', consistency: 'strong' });
  if (request.method === 'POST') {
    const raw = await request.text();
    if (raw.length > 4096) return new Response(null, { status: 413 });
    let body: Record<string, unknown>;
    try {
      body = object(JSON.parse(raw));
    } catch {
      return new Response(null, { status: 400 });
    }
    if (typeof body.token !== 'string' || !uuid.test(body.token)
      || typeof body.visit !== 'string' || !uuid.test(body.visit)) {
      return new Response(null, { status: 400 });
    }
    const profile = body.profile === null ? null : parseProfile(body.profile);
    if (body.profile !== null && !profile) return new Response(null, { status: 400 });
    const id = createHash('sha256').update(body.token).digest('hex');
    const key = BUCKETS[parseInt(id[0], 16) % BUCKETS.length];
    for (let attempt = 0; attempt < 8; attempt++) {
      const saved = await store.getWithMetadata(key, { type: 'json' });
      const bucket = (saved?.data ?? { visits: 0, visitors: {} }) as Bucket;
      const recent = bucket.visitors[id]?.recent ?? [];
      if (!recent.includes(body.visit)) {
        bucket.visits++;
        recent.unshift(body.visit);
      }
      bucket.visitors[id] = { recent: recent.slice(0, 12), profile };
      const result = await store.setJSON(key, bucket, saved
        ? { onlyIfMatch: saved.etag! } : { onlyIfNew: true });
      if (result.modified) return new Response(null, { status: 204 });
      await new Promise(resolve => setTimeout(resolve, 12 + Math.random() * 30));
    }
    return new Response(null, { status: 503 });
  }

  const selectedId = new URL(request.url).searchParams.get('player');
  const buckets = await Promise.all(BUCKETS.map(key => store.get(key, { type: 'json' }) as Promise<Bucket | null>));
  const players: RankedPlayer[] = [];
  let visits = 0;
  for (const bucket of buckets) {
    if (!bucket) continue;
    visits += bucket.visits;
    for (const [id, visitor] of Object.entries(bucket.visitors)) {
      const profile = visitor.profile;
      if (profile && Math.max(profile.normal, profile.nightmare) > 0) players.push({ ...profile, id, rank: 0 });
    }
  }
  const score = (profile: PublicProfile) => Math.max(profile.normal, profile.nightmare);
  players.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
  const selectedIndex = selectedId && idPattern.test(selectedId) ? players.findIndex(player => player.id === selectedId) : -1;
  return Response.json({
    visits,
    players: players.length,
    leaders: players.slice(0, 5).map((player, index) => ({ ...player, rank: index + 1 })),
    selected: selectedIndex < 0 ? null : { ...players[selectedIndex], rank: selectedIndex + 1 }
  }, { headers: { 'Cache-Control': 'no-store' } });
}
