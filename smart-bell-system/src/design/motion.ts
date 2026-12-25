import gsap from 'gsap'

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export const motionPresets = {
  enter: { y: 8, opacity: 0, duration: 0.24, stagger: 0.08, ease: 'power1.out' },
  toast: { y: 12, opacity: 0, duration: 0.2, ease: 'power1.out' },
}

export function animateEntrance(selector: string, root?: Element | null) {
  if (prefersReducedMotion()) return
  gsap.from(selector, { ...motionPresets.enter, scope: root ?? undefined })
}

export function animateToast(selector: string, root?: Element | null) {
  if (prefersReducedMotion()) return
  gsap.from(selector, { ...motionPresets.toast, scope: root ?? undefined })
}
