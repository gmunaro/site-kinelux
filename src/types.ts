export type Locale = 'pt' | 'en';

export interface LocalizedText {
  pt: string;
  en: string;
}

export type ProjectCategory = 'commercial' | 'vfx3d' | 'inhouse';

export type VideoSource =
  | { kind: 'vimeo'; id: string }
  | { kind: 'youtube'; id: string }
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
  gridSpan?: 'wide' | 'standard';
  badge?: LocalizedText;
}

export interface ClientLogo {
  id: string;
  name: string;
  logo: string;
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
  index: string;
  title: LocalizedText;
  description: LocalizedText;
  specs: string[];
}

export interface BreakdownScene {
  id: string;
  title: string;
  client: string;
  image: string;
  focalNote: LocalizedText;
  layers: string[];
  aspect: string;
}

export interface PackshotItem {
  id: string;
  title: LocalizedText;
  image: string;
  tag: string;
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
  poster?: boolean;
  video?: VideoSource;
  highlight?: LocalizedText;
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
