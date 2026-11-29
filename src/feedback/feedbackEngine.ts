import { FeedbackEntry } from '../types';

export interface FeedbackAggregateStats {
  totalResponses: number;
  averageRating: number;
  averageOrganizationRating: number;
  averageVenueRating: number;
  sentimentBreakdownFromRatings: {
    positive: number;
    neutral: number;
    negative: number;
  };
}

export function sanitizeFeedbackSubmission(input: {
  eventId?: string;
  eventTitle?: string;
  studentUid?: string;
  studentDepartment?: string;
  rating?: number;
  organizationRating?: number;
  venueRating?: number;
  comment?: string;
  highlights?: string;
  issuesFaced?: string;
}): { valid: boolean; error?: string; sanitized?: Omit<FeedbackEntry, 'id' | 'createdAt'> } {
  if (!input.eventId?.trim() || !input.eventTitle?.trim()) {
    return { valid: false, error: 'Event selection is required.' };
  }

  const rating = Math.round(Number(input.rating));
  const orgRating = Math.round(Number(input.organizationRating ?? rating));
  const venueRating = Math.round(Number(input.venueRating ?? rating));

  if (Number.isNaN(rating) || rating < 1 || rating > 5) {
    return { valid: false, error: 'Overall rating must be between 1 and 5.' };
  }
  if (Number.isNaN(orgRating) || orgRating < 1 || orgRating > 5) {
    return { valid: false, error: 'Organization rating must be between 1 and 5.' };
  }
  if (Number.isNaN(venueRating) || venueRating < 1 || venueRating > 5) {
    return { valid: false, error: 'Venue rating must be between 1 and 5.' };
  }

  const comment = String(input.comment || '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
  if (comment.length < 10) {
    return { valid: false, error: 'Please provide feedback comments of at least 10 characters.' };
  }

  // Strip any PII fields (studentName, studentEmail, studentId) so raw student identities are never persisted
  return {
    valid: true,
    sanitized: {
      eventId: input.eventId.trim(),
      eventTitle: input.eventTitle.trim().slice(0, 180),
      studentUid: input.studentUid?.trim(),
      studentDepartment: input.studentDepartment?.trim().slice(0, 120) || 'General',
      rating,
      organizationRating: orgRating,
      venueRating: venueRating,
      comment: comment.slice(0, 1200),
      highlights: input.highlights ? String(input.highlights).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 400) : '',
      issuesFaced: input.issuesFaced ? String(input.issuesFaced).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 400) : ''
    }
  };
}

export function computeFeedbackStats(entries: FeedbackEntry[]): FeedbackAggregateStats {
  if (!entries || entries.length === 0) {
    return {
      totalResponses: 0,
      averageRating: 0,
      averageOrganizationRating: 0,
      averageVenueRating: 0,
      sentimentBreakdownFromRatings: { positive: 0, neutral: 0, negative: 0 }
    };
  }

  const total = entries.length;
  const sumOverall = entries.reduce((acc, e) => acc + (Number(e.rating) || 0), 0);
  const sumOrg = entries.reduce((acc, e) => acc + (Number(e.organizationRating) || Number(e.rating) || 0), 0);
  const sumVenue = entries.reduce((acc, e) => acc + (Number(e.venueRating) || Number(e.rating) || 0), 0);

  let pos = 0;
  let neu = 0;
  let neg = 0;
  for (const e of entries) {
    if (e.rating >= 4) pos++;
    else if (e.rating === 3) neu++;
    else neg++;
  }

  return {
    totalResponses: total,
    averageRating: Math.round((sumOverall / total) * 10) / 10,
    averageOrganizationRating: Math.round((sumOrg / total) * 10) / 10,
    averageVenueRating: Math.round((sumVenue / total) * 10) / 10,
    sentimentBreakdownFromRatings: {
      positive: Math.round((pos / total) * 100),
      neutral: Math.round((neu / total) * 100),
      negative: Math.round((neg / total) * 100)
    }
  };
}
