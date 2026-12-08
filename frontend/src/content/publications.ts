/**
 * Papers, preprints and articles about SmartSarmaya. Add an entry when a
 * piece exists; the page shows a short note while the list is empty.
 */
export type PublicationStatus = "draft" | "submitted" | "accepted" | "published";

export type Publication = {
  title: string;
  /** Journal, conference, preprint server or outlet. */
  venue: string;
  /** YYYY-MM-DD, or YYYY-MM when only the month is known. */
  date: string;
  /** Public link. Leave empty for a draft that is not online. */
  link: string;
  status: PublicationStatus;
  authors?: string[];
};

export const PUBLICATIONS: Publication[] = [];
