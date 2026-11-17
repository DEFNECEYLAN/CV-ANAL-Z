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
          {opacity: .35, transform: "translateY(12px)"},
          {opacity: 1, transform: "translateY(0)"},
        ], {duration: 480, easing: "cubic-bezier(.2,.7,.2,1)"});
        if (entry.target.matches(".process-sheet")) {
          const scanner = entry.target.querySelector(".cv-scan-line");
          if (scanner) play(scanner, [
            {transform: "translateY(0)", opacity: 0},
            {transform: "translateY(6px)", opacity: .8, offset: .12},
            {transform: "translateY(80px)", opacity: .8, offset: .85},
            {transform: "translateY(88px)", opacity: 0},
          ], {duration: 1050, delay: 180, easing: "ease-in-out"});
          entry.target.querySelectorAll(".sheet-row").forEach((row, index) => play(row, [
            {opacity: .35, transform: "translateX(7px)"},
            {opacity: 1, transform: "translateX(0)"},
          ], {duration: 380, delay: 850 + index * 160, fill: "backwards", easing: "ease-out"}));
          entry.target.querySelectorAll(".cv-proof").forEach(mark => play(mark, [
            {opacity: 0}, {opacity: 1},
          ], {duration: 250, delay: 1050, fill: "backwards"}));
        }
      });
    }, {threshold: .08});
    root.current.querySelectorAll(".hero-copy, .process-sheet, .process-columns article, .recruiter-strip").forEach(element => observer.observe(element));
    const stop = () => {if (preference.matches) animations.forEach(animation => animation.cancel());};
    preference.addEventListener("change", stop);
    return () => {observer.disconnect();animations.forEach(animation => animation.cancel());preference.removeEventListener("change", stop);};
  }, []);
  return <div ref={root}>{children}</div>;
}
