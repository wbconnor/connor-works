// Home page cards (DESIGN.md §5). The new-child-app skill appends entries here, so keep this
// shape and file location stable. Cards render newest first (reverse array order), and a card
// only appears once its app's urlEnv is set at build time (lib/projects.ts).

export type Project = {
  app: string; // key in the zone registry, e.g. 'meridian-underground'
  title: string; // e.g. 'Meridian Underground'
  description: string; // one sentence, ≤ 140 characters
  href: string; // the app's first prefix, e.g. '/meridian-underground'
  image: string; // path under /public, e.g. '/projects/meridian-underground.webp'
  imageAlt: string; // describes the image, not the app name
  highlightColor?: string; // hex, e.g. '#244653'; falls back to accent-default
  listed: boolean; // false = registered app with no public card
};

export const projects: Project[] = [
  {
    app: 'meridian-underground',
    title: 'Meridian Underground',
    description: 'A home theater showcase, a public movie collection, and movie-night invitations with RSVPs.',
    href: '/meridian-underground',
    image: '/projects/meridian-underground.webp',
    imageAlt:
      'View from behind the main seats: a projection screen flanked by tower speakers and subwoofers, with speakers mounted overhead',
    highlightColor: '#244653',
    listed: true,
  },
  {
    app: 'westerville-startup-guild',
    title: 'Westerville Startup Guild',
    description: 'A free directory of small, local businesses in and around Westerville, Ohio.',
    href: '/startup-guild',
    image: '/projects/placeholder.webp',
    imageAlt: 'Placeholder image for Westerville Startup Guild',
    listed: true,
  },
];
