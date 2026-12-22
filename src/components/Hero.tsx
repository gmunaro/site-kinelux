import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { Locale, ProjectItem } from '../types';
import { getCopy } from '../data/i18n';
import { HERO_SHOTS } from '../data/films';
import { PROJECTS, SHOWREEL } from '../data/kinelux';
import { assetUrl } from '../lib/assets';
import { useAmbientVideo, useInView, useMediaQuery } from '../lib/useAmbientVideo';

interface HeroProps {
  locale: Locale;
  onPlayShowreel: () => void;
  onPlayProject: (project: ProjectItem) => void;
  onOpenBriefing: () => void;
}

const SHOTS = HERO_SHOTS.flatMap(({ slug, start }) => {
  const project = PROJECTS.find((p) => p.slug === slug);
  return project ? [{ project, start }] : [];
});

export function Hero({ locale, onPlayShowreel, onPlayProject, onOpenBriefing }: HeroProps) {
  const copy = getCopy(locale);
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stripRef = useRef<HTMLUListElement>(null);
  const ambient = useAmbientVideo();
  const portrait = useMediaQuery('(orientation: portrait)');
  const onScreen = useInView(sectionRef);
  const [pausedByUser, setPausedByUser] = useState(false);
  const [started, setStarted] = useState(false);
  const [current, setCurrent] = useState(0);
  const cut = portrait ? 'hero-tall' : 'hero-wide';
  const running = ambient && onScreen && !pausedByUser;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!running) {
      video.pause();
      return;
    }
    video.play().catch(() => {});

    // Fills the bar of the film on screen; the bars are the timeline of the edit
    let frame = 0;
    const tick = () => {
      const time = video.currentTime;
      const end = video.duration || Infinity;
      let index = 0;
      SHOTS.forEach((shot, i) => {
        const next = SHOTS[i + 1]?.start ?? end;
        const progress = Math.min(1, Math.max(0, (time - shot.start) / (next - shot.start)));
        if (time >= shot.start) index = i;
        const bar = stripRef.current?.children[i]?.querySelector<HTMLElement>('[data-bar]');
        if (bar) bar.style.transform = `scaleX(${progress})`;
      });
      setCurrent(index);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, cut]);

  return (
    <section
      ref={sectionRef}
      className="relative flex min-h-[100svh] flex-col justify-end overflow-hidden"
    >
      <picture>
        <source media="(orientation: portrait)" srcSet={assetUrl('media/loops/hero-tall.jpg')} />
        <img
          src={assetUrl('media/loops/hero-wide.jpg')}
          alt=""
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
      </picture>
      {ambient && (
        <video
          key={cut}
          ref={videoRef}
          src={assetUrl(`media/loops/${cut}.mp4`)}
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
          tabIndex={-1}
          onPlaying={() => setStarted(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
            started ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(to_top,rgba(7,7,9,0.96)_0%,rgba(7,7,9,0.72)_32%,rgba(7,7,9,0.12)_68%,rgba(7,7,9,0.35)_100%)]"
      />

      <div
        className="relative pt-32"
        style={{ paddingBottom: 'calc(1.5rem + var(--safe-bottom))' }}
      >
        {/* Follows the height of the text, so it reads over the brightest shots at any size */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent,rgba(7,7,9,0.66)_8.5rem,rgba(7,7,9,0.72))] lg:[mask-image:linear-gradient(to_right,black_38%,transparent_75%)]"
        />
        <div className="shell relative">
          <h1 className="display display-xl max-w-[17ch]">{copy.hero.title}</h1>
          <p className="lead mt-5">{copy.hero.subtitle}</p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button type="button" onClick={onPlayShowreel} className="btn btn-primary">
              <Play aria-hidden="true" className="h-4 w-4 fill-current" />
              {copy.hero.watchReel}
              <span className="timecode">{SHOWREEL.duration}</span>
            </button>
            <button type="button" onClick={onOpenBriefing} className="btn btn-quiet">
              {copy.nav.cta}
            </button>
            {ambient && (
              <button
                type="button"
                onClick={() => setPausedByUser((prev) => !prev)}
                aria-label={pausedByUser ? copy.hero.play : copy.hero.pause}
                className="ml-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center text-ink/80 transition-colors hover:text-ink"
              >
                {pausedByUser ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
              </button>
            )}
          </div>

          {/* Films in the opening edit. On small screens only the one on screen shows its name. */}
          <ul
            ref={stripRef}
            aria-label={copy.hero.filmsLabel}
            className="relative mt-9 grid grid-cols-6 gap-x-1.5 pb-14 lg:gap-x-5 lg:pb-0"
          >
            {SHOTS.map(({ project }, i) => {
              const active = i === current;
              return (
                <li key={project.slug}>
                  <span aria-hidden="true" className="block h-0.5 overflow-hidden bg-ink/25">
                    <span
                      data-bar
                      className="block h-full origin-left bg-accent"
                      style={{ transform: 'scaleX(0)' }}
                    />
                  </span>
                  <button
                    type="button"
                    onClick={() => onPlayProject(project)}
                    aria-label={`${copy.work.watchFilm}: ${project.client}, ${project.title}`}
                    className={`min-h-14 w-full cursor-pointer py-2.5 text-left transition-colors hover:text-ink max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 lg:static ${
                      active ? 'text-ink' : 'text-ink/60 max-lg:invisible'
                    }`}
                  >
                    <span className="block truncate text-[0.9375rem] font-medium">
                      {project.client}
                    </span>
                    <span className="block truncate text-[0.9375rem] opacity-75">
                      {project.title}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
