// Phase 5.2 swept collision. sweepFrame reduces ship and obstacle motion to
// one static relative-path problem and returns the earliest contact, writing
// into a single module-level HitEvent. Every returned event is therefore
// read synchronously, before the next sweepFrame call reuses it.
import { describe, expect, it } from "vitest";
import { SHIP_SPHERES, sweepFrame } from "./collision";
import type { FrameMotion, ObstacleRecord } from "./types";

function obstacle(o: {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
}): ObstacleRecord {
  return { kind: "asteroid", yaw: 0, spin: 0, spawnDistance: 0, ...o };
}

/** Stationary ship, obstacle closing by dz over the frame (worked example). */
function closingMotion(dz: number, distance0 = 100): FrameMotion {
  return {
    shipX0: 0,
    shipY0: 0,
    shipX1: 0,
    shipY1: 0,
    dz,
    distance0,
    distance1: distance0 + dz,
  };
}

describe("collision tunneling regression", () => {
  it("sweeps a hit when both discrete endpoints are outside the hull spheres", () => {
    const o = obstacle({ id: 42, x: 1.3, y: 0, z: -0.5, radius: 0.4 });
    const m = closingMotion(1.65); // distance0 100, distance1 101.65
    expect(m.distance0).toBe(100);
    expect(m.distance1).toBe(101.65);

    // Endpoint fact: at frame start (z = -0.5) and frame end (z = 1.15) the
    // obstacle centre is farther than sumR from both hull sphere centres,
    // so a discrete endpoint test sees no contact at either end.
    const endZ = o.z + m.dz;
    for (const sph of SHIP_SPHERES) {
      const sumR = sph.radius + o.radius;
      const atStart = Math.hypot(-o.x, -o.y, sph.z - o.z);
      const atEnd = Math.hypot(-o.x, -o.y, sph.z - endZ);
      expect(atStart, `sphere z=${sph.z} at start: ${atStart} > ${sumR}`).toBeGreaterThan(sumR);
      expect(atEnd, `sphere z=${sph.z} at end: ${atEnd} > ${sumR}`).toBeGreaterThan(sumR);
    }

    const hit = sweepFrame([o], m, 1);
    expect(hit, "mid-frame crossing must be caught").not.toBeNull();
    expect(hit!.obstacleId).toBe(42);
    expect(hit!.distance).toBeGreaterThanOrEqual(m.distance0);
    expect(hit!.distance).toBeLessThanOrEqual(m.distance1);
    // Entry at t = 0.352 of the frame: 100 + 1.65 * 0.352 = 100.58.
    expect(hit!.distance).toBeCloseTo(100.58, 2);
  });
});

describe("collision near misses", () => {
  it("grazing miss: the closest approach stays outside the hull", () => {
    const o = obstacle({ id: 7, x: 1.45, y: 0, z: -1.0, radius: 0.4 });
    expect(sweepFrame([o], closingMotion(1.65), 1)).toBeNull();
  });

  it("gap threading: two obstacles leave the centre lane open", () => {
    const left = obstacle({ id: 8, x: -2, y: 0, z: -1.0, radius: 0.9 });
    const right = obstacle({ id: 9, x: 2, y: 0, z: -1.0, radius: 0.9 });
    expect(sweepFrame([left, right], closingMotion(1.65), 2)).toBeNull();
  });
});

describe("collision earliest hit ordering", () => {
  it("returns the earliest contact regardless of array order", () => {
    // Both sit beyond the hull spheres at frame start (nose front is
    // z = -2.6), so both are genuine swept contacts with t > 0: the nearer
    // one enters at t = 0.242, the farther at t = 0.800.
    const near = obstacle({ id: 1, x: 0, y: 0, z: -3.0, radius: 0.4 });
    const far = obstacle({ id: 2, x: 0, y: 0, z: -3.92, radius: 0.4 });
    const m = closingMotion(1.65, 0);

    // Values are captured before the shared HitEvent is reused.
    const nearHit = sweepFrame([near], m, 1);
    const nearId = nearHit?.obstacleId;
    const nearDist = nearHit?.distance;
    const farHit = sweepFrame([far], m, 1);
    const farId = farHit?.obstacleId;
    const farDist = farHit?.distance;

    expect(nearId).toBe(1);
    expect(farId).toBe(2);
    expect(nearDist!).toBeLessThan(farDist!); // 0.40 < 1.32

    // Far listed first: the nearer contact must still win.
    expect(sweepFrame([far, near], m, 2)?.obstacleId).toBe(1);
    expect(sweepFrame([near, far], m, 2)?.obstacleId).toBe(1);
  });
});

describe("collision distance interpolation", () => {
  it("hit distance lies in [distance0, distance1] and grows with contact time", () => {
    // Worked tunneling example interpolates inside its frame.
    const o = obstacle({ id: 42, x: 1.3, y: 0, z: -0.5, radius: 0.4 });
    const hit = sweepFrame([o], closingMotion(1.65), 1);
    expect(hit!.distance).toBeGreaterThanOrEqual(100);
    expect(hit!.distance).toBeLessThanOrEqual(101.65);

    // Already overlapping at frame start: t = 0 yields distance0 exactly.
    const overlapping = obstacle({ id: 9, x: 0.2, y: 0, z: 0.5, radius: 0.5 });
    const atStart = sweepFrame([overlapping], closingMotion(1.65, 7), 1);
    expect(atStart!.distance).toBe(7);

    // Monotone in t: with identical motion, the later contact of the
    // earliest-hit pair maps to the larger distance (values captured before
    // the shared event is reused).
    const near = obstacle({ id: 1, x: 0, y: 0, z: -3.0, radius: 0.4 });
    const far = obstacle({ id: 2, x: 0, y: 0, z: -3.92, radius: 0.4 });
    const m = closingMotion(1.65, 0);
    const h1 = sweepFrame([near], m, 1);
    const nearDist = h1!.distance;
    const h2 = sweepFrame([far], m, 1);
    expect(h2!.distance).toBeGreaterThan(nearDist);
    // One module-level HitEvent is reused across calls, by contract.
    expect(h2).toBe(h1);
  });
});

describe("collision robustness", () => {
  it("skips obstacles with non-finite or invalid fields without crashing", () => {
    const m = closingMotion(1.65);
    const variants: ObstacleRecord[] = [
      obstacle({ id: 1, x: NaN, y: 0, z: -1, radius: 0.4 }),
      obstacle({ id: 2, x: 0, y: NaN, z: -1, radius: 0.4 }),
      obstacle({ id: 3, x: 0, y: 0, z: NaN, radius: 0.4 }),
      obstacle({ id: 4, x: 0, y: 0, z: -1, radius: NaN }),
      obstacle({ id: NaN, x: 0, y: 0, z: -1, radius: 0.4 }),
      obstacle({ id: 5, x: 0, y: 0, z: -1, radius: -0.4 }),
    ];
    for (const bad of variants) {
      expect(sweepFrame([bad], m, 1), `obstacle with id ${bad.id} must be skipped`).toBeNull();
    }

    // A valid colliding obstacle still registers when mixed with a bad one.
    const good = obstacle({ id: 99, x: 0, y: 0, z: -1.0, radius: 0.5 });
    const mixed = sweepFrame([variants[0], good], m, 2);
    expect(mixed?.obstacleId).toBe(99);

    // Non-finite motion short-circuits before any obstacle is consulted.
    expect(sweepFrame([good], { ...m, shipX0: NaN }, 1)).toBeNull();
    expect(sweepFrame([good], { ...m, distance1: Infinity }, 1)).toBeNull();
  });

  it("accounts for ship lateral motion into an obstacle clear of the start pose", () => {
    const wall = obstacle({ id: 5, x: 1.5, y: 0, z: -0.5, radius: 0.4 });
    const start: FrameMotion = {
      shipX0: 0, shipY0: 0, shipX1: 0, shipY1: 0,
      dz: 0, distance0: 100, distance1: 100,
    };
    const moving: FrameMotion = {
      shipX0: 0, shipY0: 0, shipX1: 3, shipY1: 0,
      dz: 0, distance0: 100, distance1: 103,
    };

    // Both discrete endpoints of the lateral segment are outside both hull
    // spheres, so only the swept segment can register the contact.
    for (const sph of SHIP_SPHERES) {
      const sumR = sph.radius + wall.radius;
      const atStart = Math.hypot(0 - wall.x, 0 - wall.y, sph.z - wall.z);
      const atEnd = Math.hypot(3 - wall.x, 0 - wall.y, sph.z - wall.z);
      expect(atStart, `sphere z=${sph.z} at ship start`).toBeGreaterThan(sumR);
      expect(atEnd, `sphere z=${sph.z} at ship end`).toBeGreaterThan(sumR);
    }

    // With no relative motion there is no hit...
    expect(sweepFrame([wall], start, 1)).toBeNull();
    // ...but the lateral sweep crosses the hull mid-frame.
    const hit = sweepFrame([wall], moving, 1);
    expect(hit?.obstacleId).toBe(5);
    expect(hit!.distance).toBeGreaterThanOrEqual(100);
    expect(hit!.distance).toBeLessThanOrEqual(103);
    expect(hit!.distance).toBeCloseTo(100.634, 2);
  });
});
