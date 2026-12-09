// Detects two strong shakes within a short time, from device motion samples.
export interface MotionSample {
  x: number;
  y: number;
  z: number;
  t: number; // ms
}

/** Returns a function that takes motion samples and reports true when a double shake happened. */
export function shakeDetector(threshold = 28, windowMs = 900, gapMs = 150) {
  let peaks: number[] = [];
  return (s: MotionSample): boolean => {
    const magnitude = Math.sqrt(s.x * s.x + s.y * s.y + s.z * s.z);
    if (magnitude < threshold) return false;
    if (peaks.length && s.t - peaks[peaks.length - 1]! < gapMs) return false; // same jolt
    peaks = [...peaks.filter((p) => s.t - p < windowMs), s.t];
    if (peaks.length >= 2) {
      peaks = [];
      return true;
    }
    return false;
  };
}

/** iPhone needs permission, asked from a tap. Other devices allow it directly. */
export async function requestMotionPermission(): Promise<boolean> {
  const DM = (globalThis as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
  if (!DM) return false;
  if (typeof DM.requestPermission !== 'function') return true;
  try {
    return (await DM.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}
