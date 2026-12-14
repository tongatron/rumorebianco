export type Platform = 'ios' | 'android' | 'desktop';

export function platformOf(userAgent: string, touchPoints: number): Platform {
  // iPadOS reports itself as a Mac; only the touch screen gives it away.
  if (
    /iPhone|iPad|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && touchPoints > 1)
  )
    return 'ios';
  return /Android/.test(userAgent) ? 'android' : 'desktop';
}
