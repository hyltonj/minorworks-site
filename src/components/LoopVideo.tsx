"use client";

import { useEffect, useRef } from "react";

// Muted looping clip that only plays while on screen. With
// prefers-reduced-motion it never plays and the poster frame is shown.
export default function LoopVideo({ id, alt }: { id: string; alt: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) v.play().catch(() => {});
        else v.pause();
      },
      { threshold: 0.25 }
    );
    io.observe(v);
    return () => io.disconnect();
  }, []);

  return (
    <video
      ref={ref}
      className="h-full w-full object-cover"
      muted
      loop
      playsInline
      preload="none"
      poster={`/moments/${id}-poster.jpg`}
      aria-label={alt}
    >
      <source src={`/moments/${id}.webm`} type="video/webm" />
      <source src={`/moments/${id}.mp4`} type="video/mp4" />
    </video>
  );
}
