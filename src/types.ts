import type { StillId } from './data/stills';
export type Locale = 'pt' | 'en';

export interface LocalizedText {
  pt: string;
  en: string;
}

export type ProjectCategory = 'commercial' | 'vfx3d' | 'inhouse';

export type VideoSource =
  | { kind: 'vimeo'; id: string }
  | { kind: 'youtube'; id: string }
  /** Only on this site, as the master listed in src/data/films.ts. */
  | { kind: 'own'; id: string }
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
  deliverables: LocalizedText;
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
  id: StillId;
  title: LocalizedText;
  image: string;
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
