import {
  angle,
  CAR,
  clamp,
  clearBody,
  direction,
  locate,
  mix,
  offset,
  ROUTE,
  sample,
  type Section,
} from "./route";
import type { Point } from "../data/territory";

export type Commands = { gas: boolean; brake: boolean; turn: number; look: number };
export const neutral = (): Commands => ({ gas: false, brake: false, turn: 0, look: 0 });
export type Pose = {
  p: Point;
  yaw: number;
  steer: number;
  speed: number;
  s: number;
  travel: number;
};
const dt = 1 / 60;
const checks = [45, ROUTE.fork, ROUTE.enter + 5, ROUTE.leave, ROUTE.avenue + 40, ROUTE.length - 30];
export function parked(a: Section): Pose {
  return { p: a.p, yaw: a.yaw, s: a.s, steer: 0, speed: 0, travel: 0 };
}
export function canFinish(car: Pose, passed: number) {
  const { side, error, s } = locate(car.p, ROUTE.length);
  return (
    passed === checks.length &&
    Math.abs(angle(car.yaw)) < 0.21 &&
    Math.abs(side) < 1.25 &&
    error < 5 &&
    s >= ROUTE.length - 3.7 &&
    s <= ROUTE.length + 0.1 &&
    car.speed < 0.06 &&
    clearBody(car.p, car.yaw, s)
  );
}
export class Drive {
  car = parked(sample(0));
  previous = this.car;
  lastSafe = 0;
  passed = 0;
  seconds = 0;
  blocked = false;
  arrived = false;
  assisted = true;
  private accumulator = 0;
  get red() {
    return this.seconds < 2.6;
  }
  get remaining() {
    return Math.max(0, ROUTE.length - this.car.s);
  }
  resetClock() {
    this.accumulator = 0;
    this.previous = this.car;
  }
  recover() {
    this.car = parked(sample(this.lastSafe));
    this.passed = checks.filter((s) => s <= this.lastSafe).length;
    this.blocked = false;
    this.resetClock();
  }
  advance(elapsed: number, keys: Commands) {
    this.accumulator += clamp(elapsed, 0, 0.2);
    while (this.accumulator + 1e-10 >= dt) {
      this.previous = this.car;
      if (!this.arrived) this.tick(keys);
      this.accumulator -= dt;
    }
    const a = this.previous,
      b = this.car,
      t = clamp(this.accumulator / dt, 0, 1);
    return {
      ...b,
      p: [mix(a.p[0], b.p[0], t), mix(a.p[1], b.p[1], t)] as Point,
      yaw: a.yaw + angle(b.yaw - a.yaw) * t,
      travel: mix(a.travel, b.travel, t),
    };
  }
  private tick(keys: Commands) {
    this.seconds += dt;
    const c = this.car;
    const rear = offset(c.p, c.yaw, -CAR.axle / 2, 0);
    const ahead = clamp(c.speed * 0.72 + 3.5, 4.6, 12);
    const target = sample(Math.min(ROUTE.length + 2, c.s + ahead)).p;
    const bearing = angle(direction(rear, target) - c.yaw);
    const assist = Math.atan2(2 * CAR.axle * Math.sin(bearing), ahead + CAR.axle / 2);
    const manual = keys.turn !== 0;
    const limit = 0.56 / (1 + 0.011 * c.speed * c.speed);
    const steer = mix(
      c.steer,
      manual ? keys.turn * limit : this.assisted ? clamp(assist, -0.5, 0.5) : 0,
      1 - Math.exp(-dt * (manual ? 7 : 10)),
    );
    const braking = keys.brake || this.red || this.blocked;
    // Comfort cap only. Never accelerate without an active pedal.
    let cap = 15;
    if (this.assisted) {
      for (let i = 0; i <= 45; i += 3) {
        const k = Math.abs(sample(c.s + i).curvature);
        cap = Math.min(cap, Math.sqrt(2.25 / Math.max(0.001, k) + Math.max(0, i - 5) * 6));
      }
    }
    cap = Math.min(cap, Math.sqrt(5.5 * this.remaining));
    const dv = braking
      ? -7
      : c.speed > cap
        ? -4.8
        : keys.gas
          ? 3.4 - 0.009 * c.speed ** 2
          : -0.62 - 0.005 * c.speed ** 2;
    const speed = clamp(c.speed + dv * dt, 0, 15);
    const step = Math.min(((speed + c.speed) * dt) / 2, this.remaining);
    const yaw = c.yaw + (Math.tan(steer) * step) / CAR.axle;
    const p = offset(offset(rear, (yaw + c.yaw) / 2, step, 0), yaw, CAR.axle / 2, 0);
    const { s, side } = locate(p, c.s);
    const tangent = sample(s).yaw;
    // At the comfort cap each step is at most 25 cm. Check half steps during turns.
    if (
      this.blocked ||
      s < c.s - 0.01 ||
      Math.abs(angle(yaw - tangent)) > 1.25 ||
      !clearBody(p, yaw, s) ||
      (step > 0.12 &&
        !clearBody([(c.p[0] + p[0]) / 2, (c.p[1] + p[1]) / 2], (yaw + c.yaw) / 2, c.s))
    ) {
      this.blocked = true;
      this.car = { ...c, speed: 0, steer: 0 };
      return;
    }
    this.car = {
      p,
      yaw,
      s,
      steer,
      travel: c.travel + step,
      speed: this.remaining < 0.015 ? 0 : speed,
    };
    if (c.s < checks[this.passed] && s >= checks[this.passed]) this.passed++;
    if (Math.abs(side) < 0.55 && Math.abs(angle(yaw - tangent)) < 0.16 && s < ROUTE.length - 6)
      this.lastSafe = s;
    this.arrived = canFinish(this.car, this.passed);
    if (this.arrived) this.car.speed = 0;
    if (!this.arrived && this.remaining < 0.01 && this.car.speed === 0) this.blocked = true;
  }
}
