const CONVERGENCE_WAVE_BOUNDARIES = [0, .185, .355, .50, .625, .73, .82, .89, .95, 1] as const;

export interface ConvergenceFrame {
  wave: number;
  progress: number;
  strength: number;
  opacity: number;
}

/** Slows the opening pulses, then progressively shortens the middle and final pulses. */
export function getConvergenceFrame(progress: number, reducedMotion: boolean): ConvergenceFrame {
  const normalized = Math.max(0, Math.min(1, progress));
  if (reducedMotion) {
    return { wave: 0, progress: normalized, strength: 0, opacity: normalized < 1 ? 1 : 0 };
  }

  let wave = CONVERGENCE_WAVE_BOUNDARIES.length - 2;
  for (let index = 0; index < CONVERGENCE_WAVE_BOUNDARIES.length - 1; index += 1) {
    if (normalized < CONVERGENCE_WAVE_BOUNDARIES[index + 1]) {
      wave = index;
      break;
    }
  }
  const start = CONVERGENCE_WAVE_BOUNDARIES[wave];
  const end = CONVERGENCE_WAVE_BOUNDARIES[wave + 1];
  const local = Math.max(0, Math.min(1, (normalized - start) / (end - start)));
  const strength = wave / (CONVERGENCE_WAVE_BOUNDARIES.length - 2);
  const approach = Math.min(1, local / .86);
  const travel = approach ** (1.55 + strength * .65);
  const opacity = Math.max(0, Math.min(local * 12, (1 - local) / .11, 1));
  return { wave, progress: travel, strength, opacity };
}

export interface CoinDropAnimation {
  duration: number;
  frames: Keyframe[];
}

/** Builds a time-based hop and two damped bounces against the viewport floor. */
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
