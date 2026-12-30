import Matter from "matter-js";

interface SpillOptions {
  count: number;
  mouth: { x: number; y: number };
  floor: number;
  radius: number;
  width: number;
  isActive: () => boolean;
  onFrame: (index: number, body: Matter.Body) => void;
  onImpact: () => void;
}

export function spillCapsules({ count, mouth, floor, radius, width, isActive, onFrame, onImpact }: SpillOptions) {
  const engine = Matter.Engine.create({ enableSleeping: true });
  engine.gravity.y = 1.15;
  const surface = { isStatic: true, friction: .62, restitution: .72 };
  Matter.Composite.add(engine.world, [
    Matter.Bodies.rectangle(width / 2, floor + 18, width + 76, 36, surface),
    Matter.Bodies.rectangle(-16, floor / 2, 32, floor + 100, surface),
    Matter.Bodies.rectangle(width + 16, floor / 2, 32, floor + 100, surface),
  ]);
  const balls: Matter.Body[] = [];
  const step = 1000 / 60;
  let elapsed = 0;
  let impactAt = -Infinity;
  Matter.Events.on(engine, "collisionStart", ({ pairs }) => {
    if (elapsed - impactAt < 78) return;
    if (pairs.some(({ bodyA, bodyB }) => Math.max(bodyA.speed, bodyB.speed) > 2)) {
      impactAt = elapsed;
      onImpact();
    }
  });

  return new Promise<void>(resolve => {
    let previous = performance.now();
    let accumulator = step;
    function frame(now: number) {
      if (!isActive() || elapsed >= 2100 || (elapsed > 950 && balls.length === count && balls.every(ball => ball.isSleeping))) {
        Matter.Events.off(engine, "collisionStart");
        Matter.Composite.clear(engine.world, false);
        Matter.Engine.clear(engine);
        resolve();
        return;
      }
      accumulator += Math.min(now - previous, 50);
      previous = now;
      while (accumulator >= step) {
        const index = balls.length;
        const delay = Math.floor(index / 3) * 132 + index % 3 * 34;
        if (index < count && elapsed >= delay) {
          const lane = index % 3 - 1;
          const ball = Matter.Bodies.circle(mouth.x + lane * radius * .42, mouth.y, radius, {
            restitution: .72,
            friction: .36,
            frictionAir: .022,
          });
          Matter.Body.setVelocity(ball, { x: lane * (1.05 + index * .035), y: 2.6 + index % 3 * .42 });
          Matter.Body.setAngularVelocity(ball, lane * .1);
          balls.push(ball);
          Matter.Composite.add(engine.world, ball);
        }
        Matter.Engine.update(engine, step);
        elapsed += step;
        accumulator -= step;
      }
      balls.forEach((body, index) => onFrame(index, body));
      requestAnimationFrame(frame);
    }
    frame(previous);
  });
}

interface RollRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

interface RollSurface {
  r: number;
  size: number;
  tray: RollRect;
  trayFloor: number;
  floor: number;
  safeLeft: number;
  safeRight: number;
}

interface RollOptions {
  start: { x: number; y: number };
  surface: RollSurface;
  direction: number;
  depth: number;
  isActive: () => boolean;
  onFrame: (position: { x: number; y: number; angle: number; scale: number; elapsed: number }) => void;
  onImpact: () => void;
  onContact: () => void;
}

export function rollCapsule({
  start,
  surface,
  direction,
  depth,
  isActive,
  onFrame,
  onImpact,
  onContact,
}: RollOptions): Promise<{ x: number; y: number; angle: number }> {
  const engine = Matter.Engine.create({ enableSleeping: false });
  engine.gravity.x = 0;
  engine.gravity.y = 1.08;

  const trayBody = Matter.Bodies.rectangle(
    surface.tray.left + surface.tray.width / 2,
    surface.trayFloor + 7,
    Math.max(40, surface.tray.width),
    14,
    { isStatic: true, friction: 0.94, restitution: 0.12 },
  );
  const floorBody = Matter.Bodies.rectangle(
    innerWidth / 2,
    surface.floor + 10,
    innerWidth + 120,
    20,
    { isStatic: true, friction: 0.9, restitution: 0.18 },
  );
  const ball = Matter.Bodies.circle(start.x, start.y - 2, surface.r, {
    friction: 0.82,
    frictionAir: 0.022,
    restitution: 0.3,
    density: 0.0011,
    slop: 0.01,
  });
  Matter.Composite.add(engine.world, [trayBody, floorBody, ball]);
  Matter.Body.setVelocity(ball, {
    x: direction * (.28 + Math.random() * .24),
    y: -.8,
  });
  Matter.Body.setAngularVelocity(ball, ball.velocity.x / surface.r);

  const started = performance.now();
  let previous = started;
  let frame = 0;
  let finished = false;
  let floorContactPlayed = false;
  let onTray = true;
  let accumulator = 0;
  const stepMs = 1000 / 60;

  const onCollision = (event: Matter.IEventCollision<Matter.Engine>) => {
    const { pairs } = event;
    if (!pairs.some(({ bodyA, bodyB }) => bodyA === ball || bodyB === ball)) return;

    if (!floorContactPlayed && pairs.some(({ bodyA, bodyB }) =>
      (bodyA === ball && bodyB === floorBody) || (bodyB === ball && bodyA === floorBody)
    )) {
      floorContactPlayed = true;
      onImpact();
    }
    onContact();
  };

  const cleanup = () => {
    if (frame) cancelAnimationFrame(frame);
    Matter.Events.off(engine, "collisionStart", onCollision);
    Matter.Composite.clear(engine.world, false);
    Matter.Engine.clear(engine);
  };
  const lane = direction * Math.random() * Math.min(80, innerWidth * .15);
  const project = (elapsed: number, x: number, y: number) => {
    const progress = Math.min(1, elapsed / 1650);
    const approach = progress * progress * (3 - 2 * progress) * depth;
    const scale = 1 + approach * 0.42;
    const center = innerWidth / 2;
    const arc = Math.sin(progress * Math.PI) ** 2;
    return {
      x: center + (x - center) * (1 - approach / depth) + lane * arc,
      y: Math.max(surface.r * scale + 10, Math.min(innerHeight - surface.r * scale - 18, y + approach * Math.min(72, innerHeight * 0.09))),
      scale,
    };
  };

  return new Promise(resolve => {
    const finish = () => {
      if (finished) return;
      finished = true;
      const position = project(performance.now() - started, ball.position.x, ball.position.y);
      cleanup();
      resolve({ x: position.x, y: position.y, angle: ball.angle });
    };

    Matter.Events.on(engine, "collisionStart", onCollision);
    const step = (now: number) => {
      if (!isActive()) {
        finish();
        return;
      }

      accumulator += Math.min(50, now - previous);
      previous = now;
      while (accumulator >= stepMs) {
        // Once the ball rolls past the front lip, only the floor supports it.
        if (onTray && engine.timing.timestamp >= 150) {
          Matter.Composite.remove(engine.world, trayBody);
          onTray = false;
        }
        Matter.Engine.update(engine, stepMs);
        accumulator -= stepMs;
      }

      const x = Math.max(surface.safeLeft, Math.min(surface.safeRight, ball.position.x));
      const y = Math.min(ball.position.y, innerHeight - surface.r - 18);
      if (ball.position.x !== x) Matter.Body.setPosition(ball, { x, y: ball.position.y });

      const elapsed = now - started;
      const position = project(elapsed, x, y);
      onFrame({ x: position.x, y: position.y, angle: ball.angle, scale: position.scale, elapsed });

      const settled = elapsed >= 1650 && Math.abs(ball.velocity.x) < 0.18 && Math.abs(ball.velocity.y) < 0.18;
      if (elapsed >= 2600 || settled) finish();
      else frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
  });
}
