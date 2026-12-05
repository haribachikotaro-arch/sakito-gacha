import Matter from "matter-js";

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
    x: direction * (direction === 0 ? Math.random() * 0.35 : 2.2 + Math.random() * 1.2),
    y: -4.2 - Math.random() * 1.4,
  });
  Matter.Body.setAngularVelocity(
    ball,
    direction === 0 ? (Math.random() - 0.5) * 0.28 : direction * (0.24 + Math.random() * 0.16),
  );

  const started = performance.now();
  let previous = started;
  let frame = 0;
  let finished = false;
  let floorContactPlayed = false;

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
  const project = (elapsed: number, x: number, y: number) => {
    const progress = Math.min(1, elapsed / 1650);
    const approach = progress * progress * (3 - 2 * progress) * depth;
    const scale = 1 + approach * 0.42;
    return {
      x: Math.max(surface.safeLeft, Math.min(surface.safeRight, x + direction * approach * 18)),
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

      const delta = Math.min(1000 / 60, Math.max(8, now - previous));
      previous = now;
      Matter.Engine.update(engine, delta);

      const x = Math.max(surface.safeLeft, Math.min(surface.safeRight, ball.position.x));
      const y = Math.min(ball.position.y, innerHeight - surface.r - 18);
      if (ball.position.x !== x) Matter.Body.setPosition(ball, { x, y: ball.position.y });

      const elapsed = now - started;
      const position = project(elapsed, x, y);
      onFrame({ x: position.x, y: position.y, angle: ball.angle, scale: position.scale, elapsed });

      const settled = elapsed > 1250 && Math.abs(ball.velocity.x) < 0.18 && Math.abs(ball.velocity.y) < 0.18;
      if (elapsed >= 2600 || settled) finish();
      else frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
  });
}
