"use client";

import type { MotionValue } from "motion/react";
import { useEffect, useRef } from "react";
import type { FreeArea } from "./court-scene";

const GAP = 20;
// Same breakpoint as the text layout. The canvas width would be off by the scrollbar.
const WIDE = "(min-width: 1024px)";

/** Free area for each chapter: right of the text on wide screens, under it on narrow ones, always above the hour bar. */
function measure(canvas: HTMLCanvasElement, chapters: HTMLElement[], bar: HTMLElement): FreeArea[] {
  const w = canvas.clientWidth;
  const wide = window.matchMedia(WIDE).matches;
  const bottom = bar.offsetTop - GAP;
  return chapters.map((c) => {
    // offset* ignores the scroll animation's transforms
    const textRight = (c.offsetParent as HTMLElement).offsetLeft + c.offsetLeft + c.offsetWidth;
    const under = c.offsetTop + c.offsetHeight + GAP;
    // Short, wide windows have no room under the text, so the court goes beside it there too
    const beside = wide || (bottom - under < 180 && w - textRight > 220);
    if (beside) return { left: textRight, top: 72, right: w - 12, bottom: Math.max(bottom, 172) };
    return { left: 12, top: Math.min(under, Math.max(72, bottom - 80)), right: w - 12, bottom };
  });
}

/** The free area at scroll position p, easing from one chapter's to the next while their text crossfades. */
function areaAt(areas: FreeArea[], p: number): FreeArea {
  const x = p * areas.length;
  const edge = Math.min(areas.length - 1, Math.max(1, Math.round(x)));
  const t = Math.min(1, Math.max(0, (x - edge) / 0.36 + 0.5));
  const k = t * t * (3 - 2 * t);
  const [a, b] = [areas[edge - 1], areas[edge]];
  const mix = (key: keyof FreeArea) => a[key] + (b[key] - a[key]) * k;
  return { left: mix("left"), top: mix("top"), right: mix("right"), bottom: mix("bottom") };
}

/** Draws the 3D court. Only renders when the scroll position or size changed. */
export function CourtCanvas({ progress, className }: { progress: MotionValue<number>; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cleanup = () => {};
    let gone = false;

    import("./court-scene").then(({ createCourtScene }) => {
      if (gone) return;
      let scene: ReturnType<typeof createCourtScene>;
      try {
        scene = createCourtScene(canvas);
      } catch {
        return; // No WebGL: the story still reads without the court
      }
      const stage = canvas.parentElement!;
      const chapters = [...stage.querySelectorAll<HTMLElement>("[data-chapter]")];
      const bar = stage.querySelector<HTMLElement>("[data-daybar]")!;
      let areas = measure(canvas, chapters, bar);
      const draw = () => scene.render(shown, still, areaAt(areas, shown), areas[areas.length - 1]);
      let raf = 0;
      let shown = progress.get();
      let dirty = true;
      const tick = () => {
        const target = progress.get();
        const gap = target - shown;
        if (Math.abs(gap) > 0.0002) {
          shown += still ? gap : gap * 0.14;
          dirty = true;
        }
        if (dirty) {
          draw();
          dirty = false;
        }
        raf = requestAnimationFrame(tick);
      };
      const ro = new ResizeObserver(() => {
        if (!canvas.clientWidth || !canvas.clientHeight) return;
        scene.resize(canvas.clientWidth, canvas.clientHeight, window.matchMedia(WIDE).matches);
        areas = measure(canvas, chapters, bar);
        draw();
      });
      // Text reflows (fonts, edited copy) change the free area too
      for (const el of [canvas, bar, ...chapters]) ro.observe(el);
      const io = new IntersectionObserver(([e]) => {
        cancelAnimationFrame(raf);
        if (e.isIntersecting) raf = requestAnimationFrame(tick);
      });
      io.observe(canvas);
      canvas.style.opacity = "1";
      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        scene.dispose();
      };
    });
    return () => {
      gone = true;
      cleanup();
    };
  }, [progress]);

  return <canvas ref={ref} aria-hidden className={className} style={{ opacity: 0, transition: "opacity 0.9s" }} />;
}
