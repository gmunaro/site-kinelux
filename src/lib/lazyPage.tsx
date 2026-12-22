import { lazy, useState, type ComponentType } from 'react';

/**
 * Code-split page that can be loaded before it is shown. Once `preload()` resolves, the page
 * renders synchronously, so a page transition never captures the loading state.
 */
export function lazyPage<P extends object>(loader: () => Promise<{ default: ComponentType<P> }>) {
  let loaded: ComponentType<P> | null = null;
  const load = async () => {
    const module = await loader();
    loaded = module.default;
    return module;
  };
  const LazyPage: ComponentType<P> = lazy(load) as unknown as ComponentType<P>;

  function Page(props: P) {
    // Pinned for the life of this mount: swapping components would remount the page
    const [Component] = useState<ComponentType<P>>(() => loaded ?? LazyPage);
    return <Component {...props} />;
  }
  return Object.assign(Page, { preload: load });
}
