"use client";

import { motion, useReducedMotion } from "framer-motion";

/**
 * Restrained scroll reveal: a short 10px upward settle on scroll without hiding content at opacity 0.
 * Keeping opacity at 1 guarantees below-the-fold sections remain visible on fast jumps, mobile viewports, and print.
 */
export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ y: 10 }}
      whileInView={{ y: 0 }}
      viewport={{ once: true, amount: 0 }}
      transition={{ duration: 0.35, delay, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
