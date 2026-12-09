/**
 * Facts about the project and the people behind it, in one place.
 *
 * Nothing on the public site may be invented, so every value here is either a
 * known fact or a placeholder that starts with "TODO". Placeholders are never
 * rendered: a person appears only when every required field is filled in, and
 * an optional value (bio, repository) simply disappears while it is a TODO.
 *
 * To fill something in, replace the whole "TODO: ..." string with the value.
 */

export type Person = {
  name: string;
  role: string;
  affiliation: string;
  /** A public profile: LinkedIn, a university page, Google Scholar, ORCID. */
  profileUrl: string;
  bio: string;
};

export type Founder = {
  name: string;
  role: string;
  linkedin: string;
  bio: string;
};

export type ProjectConfig = {
  founder: Founder;
  team: Person[];
  /** First public launch, as YYYY-MM-DD. Drives the first changelog entry. */
  launchDate: string;
  /** Public source repository. Optional. */
  repoUrl: string;
  contactEmail: string;
};

export const PROJECT: ProjectConfig = {
  founder: {
    name: "Muhammad Qasim Riaz",
    role: "Founder and lead developer",
    linkedin: "https://www.linkedin.com/in/muhammad-qasim-riaz-37696850",
    bio: "TODO: two or three sentences about the founder, written in the third person.",
  },

  team: [
    {
      name: "TODO: full name",
      role: "Head of Architecture",
      affiliation: "TODO: institution",
      profileUrl: "TODO: public profile URL",
      bio: "TODO: one or two sentences, written in the third person.",
    },
  ],

  launchDate: "TODO: YYYY-MM-DD",

  repoUrl: "TODO: optional, the public repository URL",

  // Already published on the site before this file existed (contact page,
  // privacy policy, footer), so it is a known fact rather than a placeholder.
  contactEmail: "info@smartsarmaya.com",
};

/** True when a value has been filled in, i.e. is non-empty and not a TODO. */
export function isFilled(value: string | null | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && !/^TODO\b/i.test(trimmed);
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** A value to show, or null while it is still a placeholder. */
export function filled(value: string | null | undefined): string | null {
  return isFilled(value) ? value.trim() : null;
}

/**
 * Team members whose required fields are all filled in. The bio is optional:
 * a member with a TODO bio is shown without one.
 */
export function visibleTeam(): Person[] {
  return PROJECT.team.filter(
    (person) =>
      isFilled(person.name) &&
      isFilled(person.role) &&
      isFilled(person.affiliation) &&
      isFilled(person.profileUrl) &&
      isHttpUrl(person.profileUrl.trim()),
  );
}

/** The launch date as YYYY-MM-DD, or null while it is still a placeholder. */
export function launchDate(): string | null {
  const value = filled(PROJECT.launchDate);
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** The repository URL, or null while it is still a placeholder. */
export function repoUrl(): string | null {
  const value = filled(PROJECT.repoUrl);
  return value && isHttpUrl(value) ? value : null;
}
