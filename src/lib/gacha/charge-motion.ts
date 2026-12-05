const CONVERGENCE_WAVE_BOUNDARIES = [0, .17, .32, .45, .57, .68, .77, .85, .91, .96, 1] as const;

export interface ConvergenceFrame {
  wave: number;
  progress: number;
  strength: number;
  opacity: number;
}

// Each pulse restarts at the screen edge so every convergence reaches the coin.
export function getConvergenceFrame(progress: number, reducedMotion: boolean): ConvergenceFrame {
  const normalized = Math.max(0, Math.min(1, progress));
  const waveCount = CONVERGENCE_WAVE_BOUNDARIES.length - 1;
  let wave = waveCount - 1;
  for (let index = 0; index < waveCount; index += 1) {
    if (normalized < CONVERGENCE_WAVE_BOUNDARIES[index + 1]) {
      wave = index;
      break;
    }
  }
  const start = CONVERGENCE_WAVE_BOUNDARIES[wave];
  const end = CONVERGENCE_WAVE_BOUNDARIES[wave + 1];
  const waveProgress = (normalized - start) / (end - start);
  const motionFactor = reducedMotion ? .55 : 1;
  const strength = wave / (waveCount - 1) * motionFactor;
  // Leave time at the rim so a slow frame does not cut off the impact.
  const approach = Math.min(1, waveProgress / .68);
  const travel = approach ** (1.55 + strength * .65);
  const opacity = Math.max(0, Math.min(waveProgress * 12, (1 - waveProgress) / .11, 1)) * motionFactor;
  return { wave, progress: travel, strength, opacity };
}

export interface CoinDropAnimation {
  duration: number;
  frames: Keyframe[];
}

// Gravity keeps the drop and rebounds consistent regardless of frame timing.
export function createCoinDropAnimation(
  start: number,
  floor: number,
  launchHeight = 22,
  gravity = 2500,
): CoinDropAnimation {
  const launchSpeed = Math.sqrt(2 * gravity * launchHeight);
  const distance = Math.max(0, floor - start);
  const impactSpeed = Math.sqrt(launchSpeed ** 2 + 2 * gravity * distance);
  const fallTime = (launchSpeed + impactSpeed) / gravity;
  const firstRebound = impactSpeed * .35;
  const secondRebound = firstRebound * .5;
  const firstReboundTime = 2 * firstRebound / gravity;
  const secondReboundTime = 2 * secondRebound / gravity;
  const duration = fallTime + firstReboundTime + secondReboundTime;
  const arcs = [
    { y: start, speed: launchSpeed, duration: fallTime },
    { y: floor, speed: firstRebound, duration: firstReboundTime },
    { y: floor, speed: secondRebound, duration: secondReboundTime },
  ];
  const frames: Keyframe[] = [{ top: `${start}px`, offset: 0 }];
  let elapsed = 0;

  for (const arc of arcs) {
    const steps = Math.ceil(arc.duration * 60);
    for (let index = 1; index <= steps; index += 1) {
      const time = arc.duration * index / steps;
      const y = arc.y - arc.speed * time + gravity * time ** 2 / 2;
      frames.push({ top: `${Math.min(floor, y)}px`, offset: Math.min(1, (elapsed + time) / duration) });
    }
    elapsed += arc.duration;
  }

  return { duration: duration * 1000, frames };
}
