import * as T from "three";
import type { Arrival, Phase } from "./session";
import { cameras } from "./session";
import { Drive, parked, type Pose } from "./drive";
import { angle, CAR, clamp, ground, K, mix, offset, ROUTE, sample } from "./route";
import type { Point } from "../data/territory";
import { createVehicle } from "./vehicle";
import { createAvenue, bounds, shoulder } from "./avenue";
import { disposeTree } from "./mesh";
import type { LandscapeUniforms } from "../regionalLandscape";
import { createDistrict } from "./district";

const world = (p: Point, above = 0) => new T.Vector3(p[0] * K, (ground(p) + above) * K, p[1] * K);
type View = { position: T.Vector3; target: T.Vector3 };
type Options = {
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  target: T.Vector3;
  uniforms: LandscapeUniforms;
  invalidate: () => void;
  reduce: () => boolean;
  park: () => View;
  session?: Arrival;
};
export function createArrival({
  scene,
  camera,
  target,
  uniforms,
  invalidate,
  reduce,
  park,
  session,
}: Options) {
  const root = new T.Group();
  root.name = "arrival";
  const street = new T.Group();
  root.add(street);
  street.scale.setScalar(K);
  const signal = createAvenue(street, uniforms);
  const district = createDistrict(street);
  const vehicle = session ? createVehicle(invalidate) : undefined;
  if (vehicle) {
    root.add(vehicle.root);
    vehicle.root.visible = false;
  }
  scene.add(root);
  uniforms.arrivalBounds.value.fromArray(bounds);
  uniforms.arrivalShoulder.value.fromArray(shoulder);
  let drive = new Drive(),
    look = 0,
    hold = 0,
    last = 0,
    index = 0,
    started = 0,
    assisted = true;
  let from: View,
    initialFov = camera.fov;
  let phase: Phase = "overview";
  let capture: Pose | undefined;
  let lastHud = 0;
  const marker = new T.Group();
  root.add(marker);
  const routePoints: T.Vector3[] = [];
  for (let s = 0; s < ROUTE.length; s += 4) routePoints.push(world(sample(s).p, 0.33));
  const routeLine = new T.Mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3(routePoints), 460, 1.03, 5),
    new T.MeshBasicMaterial({
      color: "#b82747",
      depthTest: false,
      transparent: true,
      opacity: 0.86,
    }),
  );
  routeLine.renderOrder = 51;
  marker.add(routeLine);
  for (const s of [0, ROUTE.length]) {
    const disc = new T.Mesh(
      new T.CircleGeometry(7, 32),
      new T.MeshBasicMaterial({
        color: s ? "#a80d37" : "#30343d",
        depthTest: false,
        transparent: true,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.copy(world(sample(s).p, 0.3));
    disc.renderOrder = 53;
    const rim = new T.Mesh(
      new T.CircleGeometry(10, 32),
      new T.MeshBasicMaterial({ color: "#ffffff", depthTest: false, transparent: true }),
    );
    rim.rotation.copy(disc.rotation);
    rim.position.copy(disc.position);
    rim.renderOrder = 52;
    marker.add(disc, rim);
  }
  const orbit = () => phase === "explore" || phase === "orbit" || !session;
  const continuous = () =>
    !!session && !capture && ["approach", "driving", "leaving"].includes(phase);
  function enter(next: Phase) {
    phase = next;
    started = 0;
    last = 0;
    lastHud = 0;
    look = hold = 0;
    from = { position: camera.position.clone(), target: target.clone() };
    initialFov = camera.fov;
    session?.clear();
    drive.resetClock();
    session?.publish({
      phase,
      assisted,
      camera: index,
      remaining: Math.round(drive.remaining),
      kmh: Math.round(drive.car.speed * 3.6),
      blocked: drive.blocked,
      red: drive.red,
    });
    invalidate();
  }
  if (session) {
    session.send = (a) => {
      capture = undefined;
      switch (a) {
        case "start":
          drive = new Drive();
          drive.assisted = assisted;
          index = 0;
          enter(reduce() ? "driving" : "approach");
          break;
        case "skip":
          if (phase === "approach") enter("driving");
          break;
        case "pause":
          if (phase === "driving" || phase === "orbit" || phase === "approach") enter("paused");
          break;
        case "resume":
          enter("driving");
          break;
        case "recover":
          drive.recover();
          enter("driving");
          break;
        case "orbit":
          enter("orbit");
          break;
        case "explore":
          enter("explore");
          break;
        case "park":
          enter("leaving");
          break;
        case "assist":
          assisted = drive.assisted = !assisted;
          session.publish({ assisted });
          break;
        case "camera":
          index = (index + 1) % cameras.length;
          hold = look = 0;
          session.publish({ camera: index });
          break;
        case "lookLeft":
        case "lookRight":
          hold = hold ? 0 : a === "lookLeft" ? -1 : 1;
          break;
      }
      invalidate();
    };
    enter("overview");
  }
  function overview(): View {
    const a = world(sample(0).p),
      b = world(sample(ROUTE.length).p);
    const t = a.clone().lerp(b, 0.5);
    const landscape = camera.aspect > 1.05;
    const direction = b.clone().sub(a).setY(0).normalize();
    const down = landscape ? new T.Vector3(-direction.z, 0, direction.x) : direction.negate();
    const span = a.distanceTo(b);
    // In portrait the route runs under two stacked actions and the title.
    // Keep both markers inside the remaining strip, including their white rims.
    const radius =
      (span * (landscape ? 0.65 : 0.82)) /
      Math.tan((19 * Math.PI) / 180) /
      (landscape ? Math.min(2.15, camera.aspect) : Math.min(1, camera.aspect * 2.9));
    t.addScaledVector(down, span * (landscape ? 0.018 : 0.05));
    t.y = 0;
    return {
      target: t,
      position: t
        .clone()
        .addScaledVector(down, 0.225 * radius)
        .setY(0.975 * radius),
    };
  }
  function follow(car: Pose, mode: number): View {
    const angleLook = mode === 5 ? Math.PI : mode === 2 ? -1.43 : mode === 3 ? 1.43 : look * 1.43;
    const yaw = car.yaw + angleLook;
    const driver = mode === 1;
    const aerial = mode === 4;
    // Pull back over the last block on narrow screens so the portico and both ends
    // of its banner fit above the arrival actions. Keep the driving view up to the turn.
    const portrait = camera.aspect < 0.83;
    const span = portrait ? 68 : 30;
    const near = mode !== 0 ? 0 : clamp((car.s - ROUTE.length + span + 6) / span, 0, 1);
    const behind =
      mode === 2 || mode === 3
        ? camera.aspect < 0.83
          ? 9.7
          : 5.98
        : mode === 5
          ? 6.35
          : aerial
            ? 14
            : driver
              ? 0
              : portrait
                ? 9 + near * clamp(23 / camera.aspect - 9, 14, 48)
                : 7.35 + near * 7.2;
    const height =
      mode === 5
        ? 1.25
        : aerial
          ? 33
          : driver
            ? CAR.eyes
            : portrait
              ? 2.73 + near * 2.35
              : phase === "arrived"
                ? 1.96
                : 2.73;
    const lateral = driver
      ? -0.38
      : aerial
        ? 0
        : (-1.48 - near * 1.25) * clamp(1 - Math.abs(angleLook) * 2.6, 0, 1);
    const origin = driver ? offset(car.p, car.yaw, 0.276, lateral) : car.p;
    let eye = driver ? origin : offset(origin, yaw, -behind, lateral);
    if (!driver && !aerial) {
      const hit = district.clearance(origin, eye);
      const distance = Math.min(
        hit - 0.6,
        behind,
        Math.abs(angleLook) > 1.22 && mode !== 5 ? 5.98 : behind,
      );
      if (distance < behind - 0.6001) eye = offset(origin, yaw, -Math.max(3.25, distance), 0);
    }
    const pos = world(eye, height);
    const anticipation = angle(sample(car.s + Math.min(8, car.speed * 0.42)).yaw - car.yaw);
    const ahead = offset(
      origin,
      yaw + anticipation * 0.28,
      driver ? 12 : aerial ? 6 : mode === 5 ? 0 : 5,
      driver || aerial ? 0 : -near * 4.1,
    );
    const aim = world(ahead, driver ? 1.16 : aerial ? 0 : 0.79 + near * 2.62);
    if (!driver && !aerial) pos.y = Math.max(pos.y, world(origin, 1.82).y);
    return { position: pos, target: aim };
  }
  function pose(v: View, fov: number) {
    camera.position.copy(v.position);
    target.copy(v.target);
    camera.fov = fov;
    camera.lookAt(target);
  }
  function frame(now: number) {
    marker.visible = !!session && phase === "overview";
    if (!session) {
      district.update([target.x / K, target.z / K], 0, camera.position.y / K);
      return;
    }
    const elapsed = last ? Math.min(0.2, (now - last) / 1000) : 0;
    last = now;
    started ||= now;
    const keys = session.input;
    const car = capture ?? (phase === "driving" ? drive.advance(elapsed, keys) : drive.car);
    if (drive.arrived && phase === "driving") enter("arrived");
    const driving = phase === "driving";
    if (!lastHud || now - lastHud > 100 || drive.blocked !== session.state.blocked) {
      lastHud = now;
      const s = car.s;
      const red = drive.red && !(capture && s > 0);
      session.publish({
        remaining: Math.round(ROUTE.length - s),
        kmh: Math.round(car.speed * 3.6),
        red,
        blocked: drive.blocked,
        message: drive.blocked
          ? "Limite da pista"
          : red
            ? "Aguarde o verde"
            : s < ROUTE.fork - 140
              ? "Av. Tuparendi"
              : s < ROUTE.leave + 12
                ? "2ª saída · Av. Benvenuto de Conti"
                : s < ROUTE.length - 78
                  ? "Av. Benvenuto de Conti"
                  : "Reduza e pare · Portão 3",
      });
    }
    look = mix(look, keys.look || hold, reduce() ? 1 : 1 - Math.exp(-elapsed * 8));
    signal(capture && capture.s > 0 ? 3 : drive.seconds);
    if (vehicle) {
      vehicle.root.visible = phase !== "overview" && phase !== "explore";
      vehicle.update(
        car,
        keys.brake || !car.speed || car.speed < drive.previous.speed,
        index === 1 && phase !== "orbit" && phase !== "arrived",
      );
    }
    const fov =
      index === 5
        ? 41
        : index === 1
          ? 72
          : camera.aspect < 0.83 && (index === 2 || index === 3)
            ? 91
            : camera.aspect < 0.83
              ? 64
              : 53;
    if (phase === "overview") pose(overview(), 38);
    else if (orbit()) {
      if (started === now) {
        const center = phase === "orbit" ? world(car.p) : world(sample(ROUTE.enter).p);
        center.y = 0;
        pose({ target: center, position: center.clone().add(new T.Vector3(-32, 68, 17)) }, 38);
      }
    } else if (phase === "approach" || phase === "leaving") {
      const going = phase === "approach";
      const end = going ? follow(car, 0) : park();
      const t = reduce() ? 1 : clamp((now - started) / (going ? 2250 : 1650), 0, 1);
      const k = t * t * (3 - 2 * t);
      const a = going ? 1 - (1 - k) ** 2 : k;
      const position = from.position.clone().lerp(end.position, a);
      position.y = mix(from.position.y, end.position.y, going ? k ** 2 : 1 - (1 - k) ** 2);
      const aim = from.target.clone().lerp(end.target, a);
      pose({ position, target: aim }, mix(initialFov, going ? fov : 38, k));
      if (t === 1) {
        if (going) enter("driving");
        else session.close();
      }
    } else
      pose(
        follow(car, phase === "arrived" ? 0 : index),
        phase === "arrived" ? (camera.aspect < 0.83 ? 68 : 55) : fov,
      );
    district.update(
      orbit() ? [target.x / K, target.z / K] : car.p,
      driving ? car.speed : 0,
      (camera.position.y - ground(car.p) * K) / K,
    );
  }
  return {
    frame,
    orbit,
    continuous,
    inspect(s: number | null, view = 0) {
      if (!session) return;
      index = view;
      lastHud = 0;
      capture = s === null ? undefined : parked(sample(clamp(s, 0, ROUTE.length)));
      invalidate();
    },
    elevation(x: number, z: number) {
      return x < -118 ? ground([x / K, z / K]) * K : 0;
    },
    root,
    stats: () => ({
      speed: drive.car.speed,
      camera: index,
      assisted,
      keys: session?.input,
      s: drive.car.s,
      ...ROUTE,
      phase,
      pass: drive.passed,
      travel: drive.car.travel,
      blocked: drive.blocked,
      detail: district.count(),
    }),
    dispose() {
      if (session) {
        session.send = () => {};
        session.clear();
      }
      uniforms.arrivalBounds.value.set(1, 1, -1, -1);
      uniforms.arrivalShoulder.value.set(1, 1, -1, -1);
      district.dispose();
      disposeTree(root);
    },
  };
}
export type ArrivalController = ReturnType<typeof createArrival>;
