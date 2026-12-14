/**
 * Shared types for analytics utilities
 */

export interface UserSummary {
  user: string;
  userKey?: string;
  userId?: string;
  appClientId?: string;
  reportedUsernames?: string[];
  reportedUserIds?: string[];
  totalCredits: number;
  modelBreakdown: Record<string, number>;
  organization?: string;
  costCenter?: string;
  costCenters?: string[];
}
