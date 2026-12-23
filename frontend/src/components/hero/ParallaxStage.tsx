"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Writes the pointer position onto the hero as --px / --py, each in the range
 * -0.5 to 0.5. Every bit of the movement itself is CSS, so the whole parallax
 * costs a few lines of JavaScript rather than an animation library, and the
 * orbit markup inside stays a server component.
 */
export default function ParallaxStage({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const stage = ref.current;
    if (!stage) return;

    const motion = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    const preview = stage.querySelector<HTMLElement>(".hero-preview strong");
    let frame = 0;
    let button: HTMLElement | null = null;
    let latest: PointerEvent | null = null;

    function showPreview() {
      if (!stage || !preview) return;
      const chip = stage.querySelector<HTMLElement>(".orbit-chip:focus-visible")
        ?? stage.querySelector<HTMLElement>(".orbit-chip:hover");
      const label = chip?.dataset.preview ?? "";
      if (preview.textContent !== label) preview.textContent = label;
    }

    const resetButton = () => {
      button?.style.removeProperty("--pull-x");
      button?.style.removeProperty("--pull-y");
      button = null;
    };

    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      latest = null;
      resetButton();
      stage.removeAttribute("data-tracking");
      stage.style.removeProperty("--px");
      stage.style.removeProperty("--py");
    };

    const draw = () => {
      frame = 0;
      if (!latest) return;
      const box = stage.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const { clientX, clientY, target } = latest;
      const next = target instanceof Element ? target.closest<HTMLElement>(".hero-actions a") : null;
      const bounds = next?.getBoundingClientRect();
      if (button !== next) resetButton();
      button = next;
      if (button && bounds) {
        // Pull only the label. The link's hit area stays put.
        button.style.setProperty("--pull-x", `${((clientX - bounds.left) / bounds.width - 0.5) * 9}px`);
        button.style.setProperty("--pull-y", `${((clientY - bounds.top) / bounds.height - 0.5) * 5}px`);
      }
      stage.style.setProperty("--px", ((clientX - box.left) / box.width - 0.5).toFixed(4));
      stage.style.setProperty("--py", ((clientY - box.top) / box.height - 0.5).toFixed(4));
      stage.dataset.tracking = "true";
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !motion.matches) return;
      latest = event;
      if (!frame) frame = requestAnimationFrame(draw);
    };

    const events = ["pointerover", "pointerout", "focusin", "focusout"];
    const refresh = () => queueMicrotask(showPreview);
    events.forEach(name => stage.addEventListener(name, refresh));
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerleave", reset);
    stage.addEventListener("pointercancel", reset);
    motion.addEventListener("change", reset);
    return () => {
      events.forEach(name => stage.removeEventListener(name, refresh));
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", reset);
      stage.removeEventListener("pointercancel", reset);
      motion.removeEventListener("change", reset);
      reset();
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
