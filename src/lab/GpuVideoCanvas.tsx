import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  createGpuFluidEngine,
  type FluidIntensity,
  type GpuEngineStatus,
  type GpuFluidController,
  type GpuStageMode,
} from './gpuFluidEngine';

export interface GpuVideoCanvasHandle {
  splash: (nx: number, ny: number, dx: number, dy: number, radius?: number) => void;
  clearDye: () => void;
  setPaused: (paused: boolean) => void;
}

interface GpuVideoCanvasProps {
  primarySrc: string;
  secondarySrc?: string;
  posterSrc?: string;
  mode: GpuStageMode;
  fluidIntensity: FluidIntensity;
  opticalGrain: boolean;
  chromaticStrength?: number;
  ambientPulse?: boolean;
  brushPersist?: boolean;
  splitWipe?: number | null;
  paused?: boolean;
  className?: string;
  onStatus?: (status: GpuEngineStatus) => void;
}

export const GpuVideoCanvas = forwardRef<GpuVideoCanvasHandle, GpuVideoCanvasProps>(
  function GpuVideoCanvas(
    {
      primarySrc,
      secondarySrc,
      posterSrc,
      mode,
      fluidIntensity,
      opticalGrain,
      chromaticStrength = 1,
      ambientPulse = true,
      brushPersist = false,
      splitWipe = null,
      paused = false,
      className = '',
      onStatus,
    },
    ref,
  ) {
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const primaryVideoRef = useRef<HTMLVideoElement | null>(null);
    const secondaryVideoRef = useRef<HTMLVideoElement | null>(null);
    const engineRef = useRef<GpuFluidController | null>(null);
    const onStatusRef = useRef(onStatus);
    onStatusRef.current = onStatus;

    const [videoReady, setVideoReady] = useState(false);
    const [onScreen, setOnScreen] = useState(true);
    // Off-screen canvases neither decode video nor run the fluid sim
    const idle = paused || !onScreen;

    useEffect(() => {
      const el = wrapperRef.current;
      if (!el || typeof IntersectionObserver === 'undefined') return;
      const io = new IntersectionObserver(([entry]) => setOnScreen(entry?.isIntersecting ?? true), {
        rootMargin: '120px 0px',
      });
      io.observe(el);
      return () => io.disconnect();
    }, []);

    useEffect(() => {
      engineRef.current?.setActive(onScreen);
    }, [onScreen]);

    useImperativeHandle(ref, () => ({
      splash(nx, ny, dx, dy, radius) {
        engineRef.current?.splash(nx, ny, dx, dy, radius);
      },
      clearDye() {
        engineRef.current?.clearDye();
      },
      setPaused(nextPaused) {
        const v1 = primaryVideoRef.current;
        const v2 = secondaryVideoRef.current;
        if (nextPaused) {
          v1?.pause();
          v2?.pause();
        } else {
          void v1?.play().catch(() => {});
          void v2?.play().catch(() => {});
        }
      },
    }));

    // Mount GPU engine once per canvas element
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const controller = createGpuFluidEngine(
        canvas,
        {
          mode,
          fluidIntensity,
          opticalGrain,
          chromaticStrength,
          ambientPulse,
          brushPersist,
          splitWipe,
        },
        (status) => onStatusRef.current?.(status),
      );
      engineRef.current = controller;
      controller.setVideos(primaryVideoRef.current, secondaryVideoRef.current);

      return () => {
        controller.destroy();
        engineRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Push option updates cleanly without recreating GPU context
    useEffect(() => {
      engineRef.current?.updateOptions({
        mode,
        fluidIntensity,
        opticalGrain,
        chromaticStrength,
        ambientPulse,
        brushPersist,
        splitWipe,
      });
    }, [mode, fluidIntensity, opticalGrain, chromaticStrength, ambientPulse, brushPersist, splitWipe]);

    // Hand new sources to the engine; poster shows until the first frame decodes
    useEffect(() => {
      setVideoReady(false);
      const v1 = primaryVideoRef.current;
      const v2 = secondaryVideoRef.current;
      engineRef.current?.setVideos(v1, secondarySrc ? v2 : null);
    }, [primarySrc, secondarySrc]);

    // Play only while visible and not paused by the page
    useEffect(() => {
      const v1 = primaryVideoRef.current;
      const v2 = secondaryVideoRef.current;
      if (idle) {
        v1?.pause();
        v2?.pause();
      } else {
        void v1?.play().catch(() => {});
        if (secondarySrc) {
          void v2?.play().catch(() => {});
        }
      }
    }, [idle, secondarySrc]);

    // Keep dual Final + Clay videos frame-locked within 45ms
    useEffect(() => {
      if (!secondarySrc) return;
      const interval = window.setInterval(() => {
        const v1 = primaryVideoRef.current;
        const v2 = secondaryVideoRef.current;
        if (!v1 || !v2 || v1.readyState < 2 || v2.readyState < 2) return;
        const drift = Math.abs(v1.currentTime - v2.currentTime);
        if (drift > 0.045) {
          v2.currentTime = v1.currentTime;
        }
      }, 250);
      return () => window.clearInterval(interval);
    }, [secondarySrc]);

    return (
      <div ref={wrapperRef} className={`relative overflow-hidden bg-black ${className}`}>
        {/* Instant poster underneath until decoded video frame arrives */}
        {posterSrc && !videoReady && (
          <img
            src={posterSrc}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80"
          />
        )}

        {/* Hidden zero-copy source videos */}
        <video
          ref={primaryVideoRef}
          src={primarySrc}
          autoPlay={!idle}
          loop
          muted
          playsInline
          crossOrigin="anonymous"
          preload="auto"
          onLoadedData={() => setVideoReady(true)}
          onPlaying={() => setVideoReady(true)}
          className="pointer-events-none absolute h-px w-px opacity-0"
        />
        {secondarySrc && (
          <video
            ref={secondaryVideoRef}
            src={secondarySrc}
            autoPlay={!idle}
            loop
            muted
            playsInline
            crossOrigin="anonymous"
            preload="auto"
            className="pointer-events-none absolute h-px w-px opacity-0"
          />
        )}

        {/* Live WebGPU / WebGL2 Surface */}
        <canvas
          ref={canvasRef}
          className="block h-full w-full touch-pan-y select-none"
        />
      </div>
    );
  },
);
