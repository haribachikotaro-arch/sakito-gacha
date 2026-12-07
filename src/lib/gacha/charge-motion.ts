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
