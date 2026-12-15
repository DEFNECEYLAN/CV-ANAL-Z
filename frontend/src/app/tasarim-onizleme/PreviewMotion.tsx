"use client";

import {useEffect, useRef, type ReactNode} from "react";

export function PreviewMotion({children}: {children: ReactNode}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (preference.matches || !root.current || !("IntersectionObserver" in window)) return;
    const animations = new Set<Animation>();
    const play = (element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      const animation = element.animate(frames, options);
      animations.add(animation);
      animation.onfinish = () => animations.delete(animation);
    };
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        if (preference.matches) return;
        play(entry.target, [
          {opacity: .95, transform: "translateY(4px)"},
          {opacity: 1, transform: "translateY(0)"},
        ], {duration: 180, easing: "ease-out"});
      });
    }, {threshold: .08});
    root.current.querySelectorAll(".hero-copy, .process-sheet, .process-columns article, .recruiter-strip").forEach(element => observer.observe(element));
    const stop = () => {if (preference.matches) animations.forEach(animation => animation.cancel());};
    preference.addEventListener("change", stop);
    return () => {observer.disconnect();animations.forEach(animation => animation.cancel());preference.removeEventListener("change", stop);};
  }, []);
  return <div ref={root}>{children}</div>;
}
