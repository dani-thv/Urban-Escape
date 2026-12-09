import type { CareerStats } from '@systems/progression/PlayerProfile';
import type { SurvivorAppearance } from '@systems/progression/SurvivorAppearance';

export interface PublicProfile {
  appearance: SurvivorAppearance;
  stats: Omit<CareerStats, 'killsByType'>;
  normal: number;
  nightmare: number;
}

export interface RankedPlayer extends PublicProfile {
  id: string;
  rank: number;
}

export interface CommunitySnapshot {
  players: number;
  visits: number;
  leaders: RankedPlayer[];
  selected: RankedPlayer | null;
}
