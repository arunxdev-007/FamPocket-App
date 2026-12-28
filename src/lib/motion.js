// Fampocket motion system â€” one shared motion language across the app.
// Timing in seconds. Easing is an Apple/Linear-like ease-out.

// Cubic-bezier ease-out.
export const EASE = [0.22, 1, 0.36, 1];

// Timing tokens.
export const T_FAST = 0.15; // hover / press / quick swap
export const T_STANDARD = 0.25; // standard transitions
export const T_COMPLEX = 0.35; // page / complex transitions

// Spring for press / pill / small springy interactions.
export const SPRING = { type: 'spring', stiffness: 500, damping: 36, mass: 0.7 };

// Entrance: fade + rise.
export const fadeUp = {
  initial: { opacity: 0.65, y: 5 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: { duration: T_STANDARD, ease: EASE },
};

// Stagger container â€” orchestrates its direct motion children.
export const staggerContainer = (stagger = 0.05, delay = 0) => ({
  initial: {},
  animate: { transition: { staggerChildren: Math.min(stagger, 0.014), delayChildren: delay } },
});

// Item used inside a stagger container.
export const staggerItem = {
  initial: { opacity: 0.65, y: 5 },
  animate: { opacity: 1, y: 0, transition: { duration: T_STANDARD, ease: EASE } },
};

// Quick content swap (month / tab data changes) â€” no exit to avoid gaps.
export const swap = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: { duration: T_FAST + 0.05, ease: EASE } },
};