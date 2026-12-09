import { filled, visibleTeam } from "@/config/project";
import {
  CONTACT_EMAIL,
  EDITOR,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  SOCIAL_LINKS,
} from "@/lib/site";

/** Team members, only once every required field is filled in the config. */
const teamPeople = visibleTeam().map((person, index) => {
  const bio = filled(person.bio);
  return {
    "@type": "Person",
    "@id": `${SITE_URL}/#team-${index + 1}`,
    name: person.name,
    jobTitle: person.role,
    affiliation: { "@type": "Organization", name: person.affiliation },
    url: person.profileUrl,
    sameAs: [person.profileUrl],
    ...(bio ? { description: bio } : {}),
    memberOf: { "@id": `${SITE_URL}/#organization` },
  };
});

/**
 * The brand entity, emitted on every page. Anything that describes one page
 * rather than the site (articles, breadcrumbs, the FAQ) belongs on that page,
 * because Google only accepts structured data that matches the visible text.
 */
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/images/logo-512.png`,
      description: SITE_DESCRIPTION,
      areaServed: { "@type": "Country", name: "Pakistan" },
      founder: { "@id": EDITOR.id },
      ...(teamPeople.length
        ? { member: teamPeople.map((person) => ({ "@id": person["@id"] })) }
        : {}),
      contactPoint: {
        "@type": "ContactPoint",
        email: CONTACT_EMAIL,
        contactType: "customer support",
        availableLanguage: ["en", "ur"],
      },
      // sameAs is how Google ties the social profiles to this brand.
      ...(SOCIAL_LINKS.length
        ? { sameAs: SOCIAL_LINKS.map((link) => link.href) }
        : {}),
    },
    {
      "@type": "Person",
      "@id": EDITOR.id,
      name: EDITOR.name,
      jobTitle: EDITOR.jobTitle,
      ...(EDITOR.bio ? { description: EDITOR.bio } : {}),
      url: EDITOR.url,
      ...(EDITOR.sameAs.length ? { sameAs: EDITOR.sameAs } : {}),
      worksFor: { "@id": `${SITE_URL}/#organization` },
    },
    ...teamPeople,
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      publisher: { "@id": `${SITE_URL}/#organization` },
      inLanguage: "en",
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${SITE_URL}/stocks?q={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export default function JsonLd() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
    />
  );
}
