'use client';

// From the owner's v0 design (branch v0/guess-screen-gearbox): counts the leading number of a detail ("98.000",
// "120 HP", "1.598 cc") up from zero once, keeping its format and unit. Screen readers get the real value.

import { useEffect, useState } from "react";

const LEADING_NUMBER = /^(\d{1,3}(?:\.\d{3})+|\d+)(.*)$/;
const formatter = new Intl.NumberFormat("tr-TR");

function parse(value: string) {
  const match = LEADING_NUMBER.exec(value);
  if (!match) return null;
  const target = Number(match[1].replace(/\./g, ""));
  const grouped = match[1].includes(".");
  const suffix = match[2];
  return { target, format: (n: number) => `${grouped ? formatter.format(n) : n}${suffix}` };
}

type CountUpProps = { value: string; delay?: number; duration?: number };

export function CountUp({ value, delay = 0, duration = 700 }: CountUpProps) {
  const [shown, setShown] = useState(() => parse(value)?.format(0) ?? value);

  useEffect(() => {
    const parsed = parse(value);
    if (!parsed) return;
    let frame = 0;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      frame = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(frame);
    }
    let start = 0;
    const tick = (now: number) => {
      start ||= now;
      const progress = Math.min((now - start) / duration, 1);
      setShown(parsed.format(Math.round(parsed.target * (1 - (1 - progress) ** 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    const timer = window.setTimeout(() => {
      frame = requestAnimationFrame(tick);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [value, delay, duration]);

  return (
    <>
      <span aria-hidden="true">{shown}</span>
      <span className="sr-only">{value}</span>
    </>
  );
}
