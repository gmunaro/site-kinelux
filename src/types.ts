export type Locale = 'pt' | 'en';

export interface LocalizedText {
  pt: string;
  en: string;
}

export type ProjectCategory = 'commercial' | 'vfx3d' | 'inhouse';

export type VideoSource =
  /** Only on this site, as the master listed in src/data/films.ts. */
  | { kind: 'own'; id: string }
  /** We do not have the film; its page shows the still. */
  | { kind: 'still-only' };

export interface ProjectItem {
  slug: string;
  title: string;
  client: string;
  productionCompany?: string;
  year: string;
  publishedAt?: string;
  duration?: string;
  aspectRatio: '16/9' | '2.35/1' | '4/3';
  category: ProjectCategory;
  disciplines: LocalizedText[];
  summary: LocalizedText;
  thumbnail: string;
  video: VideoSource;
  featured?: boolean;
}

export interface ClientLogo {
  id: string;
  name: string;
  /** Omitted when the only file we have is not legible as a one-color mark; the name is set in type. */
  logo?: string;
  tier: 'marquee' | 'all';
  /** Slugs of the films shown when the logo is opened, the first one playing. */
  projects?: string[];
  /** Film without a page on the site; it opens in the player. */
  film?: ClientFilm;
}

export interface ClientFilm {
  title: string;
  src: string;
  duration: string;
  poster: string;
  /** Breakdown offered below the film, when we have one. */
  breakdown?: { src: string; duration: string };
  /** Muted preview, when we have the footage. */
  loop?: string;
}

export interface TeamMember {
  id: string;
  name: string;
  role: LocalizedText;
  bio: LocalizedText;
  photo: string;
}

export interface CapabilityItem {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
}

export interface PackshotItem {
  /** File name of the clip and of its cover (see `packshotFiles`). */
  id: string;
  title: LocalizedText;
  /** Width over height of the picture. */
  ratio: number;
}

export interface InhouseProject {
  id: string;
  slug?: string;
  title: string;
  year: string;
  format: LocalizedText;
  logline: LocalizedText;
  credits?: LocalizedText;
  image: string;
  video?: VideoSource;
}

export type ProjectTypeOption = 'commercial-3d' | 'vfx-film' | 'event-atmos' | 'inhouse-collab';
export type TimelineOption = 'urgent' | 'this-month' | 'quarter' | 'bidding';

export interface BriefingFormData {
  projectType: ProjectTypeOption;
  timeline: TimelineOption;
  name: string;
  company: string;
  contact: string;
  referenceUrl: string;
  notes: string;
}

export type RouteView =
  | { page: 'home' }
  | { page: 'work'; initialFilter?: 'all' | ProjectCategory }
  | { page: 'project'; slug: string }
  | { page: 'originals' }
  | { page: 'studio' }
  | { page: 'contact' }
  | { page: 'careers' }
  | { page: 'privacy' }
  | { page: 'admin' }
  | { page: 'lab' }
  | { page: 'not-found'; requestedPath: string };
