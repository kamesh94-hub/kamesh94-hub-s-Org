import { BudgetCategoryKey, BudgetLineItem, EventBudget } from '../types';

export const BUDGET_CATEGORIES: ReadonlyArray<{ key: BudgetCategoryKey; label: string }> = [
  { key: 'venue', label: 'Venue' },
  { key: 'food_refreshments', label: 'Food & refreshments' },
  { key: 'transportation', label: 'Transportation' },
  { key: 'certificates', label: 'Certificates' },
  { key: 'decorations', label: 'Decorations' },
  { key: 'technical_equipment', label: 'Technical equipment' },
  { key: 'marketing', label: 'Marketing' },
  { key: 'prizes', label: 'Prizes' },
  { key: 'emergency_reserve', label: 'Emergency reserve' }
];

export interface RawBudgetItemInput {
  key: BudgetCategoryKey;
  category?: string;
  allocatedAmount: number;
  rationale?: string;
  notes?: string;
}

/**
 * Programmatically recalculates all totals, percentages, remaining budget,
 * and budget cap compliance. Never trusts LLM-supplied totals or percentages.
 */
export function computeVerifiedBudgetMetrics(
  totalBudgetLimit: number,
  rawItems: RawBudgetItemInput[],
  options: { enforceCapNormalization?: boolean } = {}
): {
  items: BudgetLineItem[];
  totalAllocated: number;
  remainingBudget: number;
  utilizationPercentage: number;
  withinBudget: boolean;
} {
  const safeLimit = Math.max(0, Math.round(Number(totalBudgetLimit) || 0));

  // Ensure all 9 required categories exist cleanly
  const itemMap = new Map<BudgetCategoryKey, RawBudgetItemInput>();
  for (const raw of rawItems || []) {
    if (raw && raw.key) {
      itemMap.set(raw.key, raw);
    }
  }

  let normalizedItems = BUDGET_CATEGORIES.map(({ key, label }) => {
    const found = itemMap.get(key);
    const amount = Math.max(0, Math.round(Number(found?.allocatedAmount) || 0));
    return {
      key,
      category: label,
      allocatedAmount: amount,
      rationale: (found?.rationale || `Standard campus allocation for ${label.toLowerCase()}.`).trim(),
      notes: found?.notes?.trim()
    };
  });

  let rawTotal = normalizedItems.reduce((sum, it) => sum + it.allocatedAmount, 0);

  // Optional auto-scaling when AI overshoots totalBudgetLimit during initial generation
  if (options.enforceCapNormalization && safeLimit > 0 && rawTotal > safeLimit) {
    const ratio = safeLimit / rawTotal;
    let runningTotal = 0;
    normalizedItems = normalizedItems.map((it, idx) => {
      if (idx === normalizedItems.length - 1) {
        const adjusted = Math.max(0, safeLimit - runningTotal);
        return { ...it, allocatedAmount: adjusted };
      }
      const scaled = Math.floor(it.allocatedAmount * ratio);
      runningTotal += scaled;
      return { ...it, allocatedAmount: scaled };
    });
    rawTotal = normalizedItems.reduce((sum, it) => sum + it.allocatedAmount, 0);
  }

  const remainingBudget = safeLimit - rawTotal;
  const utilizationPercentage =
    safeLimit > 0 ? Math.round((rawTotal / safeLimit) * 1000) / 10 : rawTotal > 0 ? 100 : 0;

  const items: BudgetLineItem[] = normalizedItems.map((it) => ({
    ...it,
    percentage: rawTotal > 0 ? Math.round((it.allocatedAmount / rawTotal) * 1000) / 10 : 0
  }));

  return {
    items,
    totalAllocated: rawTotal,
    remainingBudget,
    utilizationPercentage,
    withinBudget: rawTotal <= safeLimit
  };
}

export function validateBudgetSavePayload(budget: Partial<EventBudget>): { valid: boolean; error?: string } {
  if (!budget.eventTitle?.trim()) {
    return { valid: false, error: 'Event title is required for saving a budget.' };
  }
  if (typeof budget.totalBudgetLimit !== 'number' || budget.totalBudgetLimit <= 0) {
    return { valid: false, error: 'Total budget limit must be greater than zero.' };
  }
  if (!Array.isArray(budget.items) || budget.items.length !== BUDGET_CATEGORIES.length) {
    return { valid: false, error: 'Budget must contain all 9 required institutional cost categories.' };
  }
  const hasNegative = budget.items.some((i) => Number(i.allocatedAmount) < 0 || Number.isNaN(Number(i.allocatedAmount)));
  if (hasNegative) {
    return { valid: false, error: 'Budget category amounts cannot be negative or invalid.' };
  }
  return { valid: true };
}
