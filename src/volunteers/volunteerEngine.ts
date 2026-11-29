import { VolunteerTeamKey, VolunteerTeamPlan, VolunteerAllocationPlan } from '../types';

export const VOLUNTEER_TEAMS: ReadonlyArray<{ key: VolunteerTeamKey; label: string }> = [
  { key: 'registration', label: 'Registration' },
  { key: 'technical_support', label: 'Technical Support' },
  { key: 'hospitality', label: 'Hospitality' },
  { key: 'stage_management', label: 'Stage Management' },
  { key: 'marketing', label: 'Marketing' },
  { key: 'documentation', label: 'Documentation' },
  { key: 'crowd_management', label: 'Crowd Management' }
];

export function normalizeVolunteerTeams(rawTeams: Partial<VolunteerTeamPlan>[]): {
  teams: VolunteerTeamPlan[];
  totalVolunteersRequired: number;
} {
  const byKey = new Map<VolunteerTeamKey, Partial<VolunteerTeamPlan>>();
  for (const t of rawTeams || []) {
    if (t && t.teamKey) {
      byKey.set(t.teamKey, t);
    }
  }

  const teams: VolunteerTeamPlan[] = VOLUNTEER_TEAMS.map(({ key, label }) => {
    const existing = byKey.get(key);
    const recommendedCount = Math.max(1, Math.min(100, Math.round(Number(existing?.recommendedCount) || 4)));
    return {
      teamKey: key,
      teamName: label,
      recommendedCount,
      shiftWindow: (existing?.shiftWindow || '08:30 - 17:30').trim(),
      responsibilities:
        Array.isArray(existing?.responsibilities) && existing.responsibilities.length > 0
          ? existing.responsibilities.map((r) => String(r).trim()).filter(Boolean)
          : [`Coordinate ${label.toLowerCase()} operations and report to event lead.`],
      skillsRequired:
        Array.isArray(existing?.skillsRequired) && existing.skillsRequired.length > 0
          ? existing.skillsRequired.map((s) => String(s).trim()).filter(Boolean)
          : ['Communication', 'Punctuality'],
      assignedVolunteers: Array.isArray(existing?.assignedVolunteers) ? existing.assignedVolunteers : [],
      notes: existing?.notes?.trim()
    };
  });

  const totalVolunteersRequired = teams.reduce((sum, t) => sum + t.recommendedCount, 0);
  return { teams, totalVolunteersRequired };
}

export function validateVolunteerApproval(
  plan: Partial<VolunteerAllocationPlan>,
  reviewerRole?: string
): { allowed: boolean; error?: string } {
  if (reviewerRole !== 'admin' && reviewerRole !== 'faculty') {
    return { allowed: false, error: 'Only faculty coordinators or administrators can approve volunteer allocations.' };
  }
  if (!plan.eventTitle?.trim()) {
    return { allowed: false, error: 'Event title is required.' };
  }
  if (!Array.isArray(plan.teams) || plan.teams.length !== VOLUNTEER_TEAMS.length) {
    return { allowed: false, error: 'Volunteer plan must cover all 7 operational teams.' };
  }
  return { allowed: true };
}
