import type { HazardCategory, SeverityLevel } from '../src/types/siteguard.ts';

export interface RiskWeights {
  missing_helmet: number;
  missing_vest: number;
  restricted_zone_entry: number;
  machinery_proximity: number;
  simultaneous_bonus: number;
}

export const DEFAULT_RISK_WEIGHTS: RiskWeights = {
  missing_helmet: 30,
  missing_vest: 20,
  restricted_zone_entry: 40,
  machinery_proximity: 25,
  simultaneous_bonus: 15,
};

export const RISK_METHODOLOGY_NOTICE =
  'Prototype risk-prioritization score derived from weighted visual detection events (missing helmet: 30 pts, missing vest: 20 pts, restricted-zone entry: 40 pts, simultaneous violations: +15 pts). This heuristic aids triage and is not a scientifically validated accident prediction model.';

export function mapScoreToSeverity(score: number): SeverityLevel {
  if (score >= 75) return 'CRITICAL';
  if (score >= 50) return 'HIGH';
  if (score >= 25) return 'MEDIUM';
  return 'LOW';
}

export function calculateWorkerRiskScore(
  params: {
    missingHelmet: boolean;
    missingVest: boolean;
    inRestrictedZone: boolean;
    nearMachinery?: boolean;
  },
  weights: RiskWeights = DEFAULT_RISK_WEIGHTS,
): { score: number; severity: SeverityLevel; categories: HazardCategory[] } {
  let score = 0;
  const categories: HazardCategory[] = [];

  if (params.missingHelmet) {
    score += weights.missing_helmet;
    categories.push('missing_helmet');
  }
  if (params.missingVest) {
    score += weights.missing_vest;
    categories.push('missing_vest');
  }
  if (params.inRestrictedZone) {
    score += weights.restricted_zone_entry;
    categories.push('restricted_zone_entry');
  }
  if (params.nearMachinery) {
    score += weights.machinery_proximity;
    categories.push('machinery_proximity');
  }

  if (categories.length > 1) {
    score += weights.simultaneous_bonus;
  }

  const capped = Math.min(100, score);
  return {
    score: capped,
    severity: mapScoreToSeverity(capped),
    categories,
  };
}

export function generateSafetyRecommendations(counts: {
  missingHelmet: number;
  missingVest: number;
  restrictedZone: number;
  machineryProximity: number;
}): string[] {
  const recommendations: string[] = [];

  if (counts.restrictedZone > 0) {
    recommendations.push(
      `Reinforce perimeter barricades and access signage around active restricted zones (${counts.restrictedZone} intrusion event${counts.restrictedZone > 1 ? 's' : ''} recorded).`,
    );
  }
  if (counts.missingHelmet > 0) {
    recommendations.push(
      `Conduct immediate toolbox talk on mandatory hard-hat compliance in overhead and structural deck sectors (${counts.missingHelmet} missing-helmet event${counts.missingHelmet > 1 ? 's' : ''}).`,
    );
  }
  if (counts.missingVest > 0) {
    recommendations.push(
      `Verify high-visibility reflective vest distribution at site entry turnstiles before shift start (${counts.missingVest} missing-vest event${counts.missingVest > 1 ? 's' : ''}).`,
    );
  }
  if (counts.machineryProximity > 0) {
    recommendations.push(
      `Establish dedicated spotter zones and physical exclusion buffers around heavy equipment swing radii (${counts.machineryProximity} proximity event${counts.machineryProximity > 1 ? 's' : ''}).`,
    );
  }

  if (recommendations.length === 0) {
    recommendations.push(
      'Observed detections met configured PPE and zone thresholds; continue routine camera audits across active shifts.',
    );
  }

  return recommendations;
}
