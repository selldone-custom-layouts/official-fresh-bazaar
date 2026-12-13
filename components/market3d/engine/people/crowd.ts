/*
 * Fresh Market 3D — crowd behaviour.
 *
 *  Vendors   stand by their stall, turn to face whoever comes close, greet the visitor, present their
 *            produce, chat with shoppers.
 *  Shoppers  plan curved routes around the fountain and trees, walk with human acceleration and turn
 *            rates, predict and sidestep each other (time-to-collision avoidance, keep-right bias),
 *            browse crates (eyes moving over the produce), talk to the vendor, linger by the pool.
 *            Couples and parent+child walk side by side.
 *  Locals    small groups in conversation, taking turns to talk and listen.
 *
 * Bodies are realistic motion-capture people (Person) or the procedural fallback (Character); both
 * implement Body.
 */
import { Group, MathUtils, Object3D, Vector3 } from "three";
import { Rng } from "../util/noise";
import type { Act } from "./person";

export interface Body {
  root: Object3D;
  speed: number;
  turn: number;
  lookTarget: Vector3 | null;
  readonly height?: number;
  act(kind: Act, maxDur?: number): number;
  busy(): boolean;
  stopTalking?(): void;
  update(dt: number, cam?: Vector3): void;
  dispose(): void;
}

export interface StallSpot {
  /** world position of the stall front centre and its outward normal */
  front: Vector3;
  normal: Vector3;
  /** vendor spot (world) and facing */
  vendor: Vector3;
  vendorYaw: number;
}

export interface CrowdOptions {
  stalls: StallSpot[];
  plazaRadius: number;
  /** obstacles on the plaza floor (centre + radius), e.g. the pool and planters */
  obstacles: Array<{ c: Vector3; r: number }>;
  quality: "low" | "medium" | "high";
  make: (kind: "vendor" | "walker" | "chatter" | "figure", index: number) => Body;
  /** historical figures: fixed spots, they notice the visitor and speak when clicked */
  figures?: Array<{ id: string; pos: Vector3; yaw: number; seated: boolean }>;
  /** walker index pairs [leader, follower] that walk together */
  companions?: Array<[number, number]>;
}

interface Agent {
  b: Body;
  pos: Vector3;
  heading: number;
  angVel: number;
  speed: number;
  vel: Vector3;
  radius: number;
  head: number;
}

interface Walker extends Agent {
  state: "walk" | "browse" | "linger";
  path: Vector3[];
  goalYaw: number | null;
  stall: number;
  slot: number;
  timer: number;
  maxSpeed: number;
  lane: number;
  leader: Walker | null;
  followers: Walker[];
  side: number;
  nextLook: number;
  look: Vector3;
  talked: boolean;
  glanceT: number;
  glanceCool: number;
  stuck: number;
  lastPos: Vector3;
  desired: Vector3;
  beside: Vector3;
  askAt: number;
  asideUntil: number;
}

interface Vendor extends Agent {
  baseYaw: number;
  greetCool: number;
  actTimer: number;
  nearTime: number;
  look: Vector3;
  exchange: { customer: Walker; replyAt: number; end: number; answering: boolean } | null;
}

interface FigureAgent extends Agent {
  id: string;
  baseYaw: number;
  seated: boolean;
  speakUntil: number;
}

interface Chatter extends Agent {
  partner: Chatter | null;
  turnTimer: number;
  baseYaw: number;
  look: Vector3;
  glanceUntil: number;
  nextGlance: number;
}

const tmp = new Vector3();
const tmp2 = new Vector3();
const right = new Vector3();
const counterX = [-1.12, -0.38, 0.38, 1.12];

function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class Crowd {
  readonly group = new Group();
  private vendors: Vendor[] = [];
  private walkers: Walker[] = [];
  private chatters: Chatter[] = [];
  private figures: FigureAgent[] = [];
  private readonly agents: Agent[];
  private readonly positions: Vector3[];
  private time = 0;
  private rng = new Rng(77);
  private o: CrowdOptions;
  private poolR = 2;
  private maxR: number;
  private watchedStall = -1;
  private approachingUntil = 0;
  private reservedStall = -1;
  private player = { pos: new Vector3(), vel: new Vector3(), prev: new Vector3(), init: false };
  private slots: Array<Set<number>>;

  constructor(o: CrowdOptions) {
    this.o = o;
    const rng = this.rng;
    // Leave room to pass behind a scholar while staying clear of the counter.
    this.maxR = o.plazaRadius - 1.36;
    const pool = o.obstacles.find((ob) => ob.c.lengthSq() < 0.01);
    if (pool) this.poolR = pool.r;
    this.slots = o.stalls.map(() => new Set<number>());

    // vendors
    o.stalls.forEach((s, i) => {
      const b = o.make("vendor", i);
      b.root.position.copy(s.vendor);
      b.root.rotation.y = s.vendorYaw;
      this.group.add(b.root);
      this.vendors.push({
        b, pos: b.root.position, heading: s.vendorYaw, angVel: 0, speed: 0, vel: new Vector3(), radius: 0.32, head: (b.height ?? 1.75) - 0.12,
        baseYaw: s.vendorYaw, greetCool: 0, actTimer: rng.range(3, 10), nearTime: 0, look: new Vector3(), exchange: null,
      });
    });

    // historical figures
    (o.figures || []).forEach((f, i) => {
      const b = o.make("figure", i);
      b.root.position.copy(f.pos);
      b.root.rotation.y = f.yaw;
      this.group.add(b.root);
      // Include a seated person's knees and shoes in the collider.
      const pos = f.seated ? f.pos.clone().addScaledVector(this.fwd(f.yaw), 0.28) : b.root.position;
      this.figures.push({ b, pos, heading: f.yaw, angVel: 0, speed: 0, vel: new Vector3(), radius: f.seated ? 0.45 : 0.34, head: f.seated ? 1.37 : 1.68, id: f.id, baseYaw: f.yaw, seated: f.seated, speakUntil: 0 });
    });

    // shoppers — a calm, believable number of people
    const n = o.quality === "low" ? 4 : o.quality === "medium" ? 6 : 7;
    for (let i = 0; i < n; i++) {
      const b = o.make("walker", i);
      const a = rng.range(-Math.PI, Math.PI);
      const r = rng.range(this.poolR + 1.2, this.maxR - 0.5);
      b.root.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      const heading = rng.range(-Math.PI, Math.PI);
      b.root.rotation.y = heading;
      this.group.add(b.root);
      const child = (b.height ?? 1.7) < 1.4;
      const w: Walker = {
        b, pos: b.root.position, heading, angVel: 0, speed: 0, vel: new Vector3(), radius: child ? 0.22 : 0.3, head: (b.height ?? 1.7) - 0.12,
        state: "linger", path: [], goalYaw: null, stall: -1, slot: -1, timer: rng.range(0.2, 3), maxSpeed: rng.range(0.95, 1.22),
        lane: rng.range(-0.5, 0.5), leader: null, followers: [], side: 1, nextLook: 0, look: new Vector3(), talked: false,
        glanceT: 0, glanceCool: rng.range(1, 6), stuck: 0,
        lastPos: new Vector3(), desired: new Vector3(), beside: new Vector3(), askAt: Infinity, asideUntil: 0,
      };
      w.look.copy(w.pos).add(new Vector3(Math.sin(heading), 1.4, Math.cos(heading)));
      this.walkers.push(w);
    }
    for (const [l, f] of o.companions || []) {
      const L = this.walkers[l], F = this.walkers[f];
      if (!L || !F) continue;
      F.leader = L;
      L.followers.push(F);
      F.side = L.followers.length % 2 ? 1 : -1;
      F.pos.copy(L.pos).addScaledVector(this.right(L.heading), 0.7 * F.side);
      F.heading = L.heading;
      L.maxSpeed = Math.min(L.maxSpeed, 1.02); // walking with a child / partner
    }

    // locals chatting in small groups near the entrance
    if (o.quality !== "low") {
      const R = o.plazaRadius;
      const groups: Array<[Vector3, Vector3]> = [[new Vector3(-3.3, 0, R * 0.6), new Vector3(-2.45, 0, R * 0.6 + 0.55)]];
      let k = 0;
      for (const [pa, pb] of groups) {
        const A = this.makeChatter(k++, pa, pb);
        const B = this.makeChatter(k++, pb, pa);
        A.partner = B;
        B.partner = A;
        A.turnTimer = rng.range(1, 4);
      }
    }
    this.agents = [...this.walkers, ...this.vendors, ...this.chatters, ...this.figures];
    this.positions = this.agents.map((a) => a.pos);
    // Start with a customer already inspecting a crate, not everyone
    // simultaneously leaving an idle pose as soon as the scene opens.
    const first = this.walkers[2];
    if (o.stalls.length && this.visitStall(first)) {
      first.pos.copy(first.path[first.path.length - 1]);
      first.heading = first.b.root.rotation.y = first.goalYaw!;
      first.state = "browse";
      first.path = [];
      first.askAt = 2.8;
    }
    this.resolveOverlaps(false);
  }

  private makeChatter(i: number, at: Vector3, other: Vector3): Chatter {
    const b = this.o.make("chatter", i);
    b.root.position.copy(at);
    // face the partner, opened slightly towards the plaza (a natural conversation stance)
    const yaw = Math.atan2(other.x - at.x, other.z - at.z) + (i % 2 ? -0.28 : 0.28);
    b.root.rotation.y = yaw;
    this.group.add(b.root);
    const c: Chatter = {
      b, pos: b.root.position, heading: yaw, angVel: 0, speed: 0, vel: new Vector3(), radius: 0.32, head: (b.height ?? 1.72) - 0.12,
      partner: null, turnTimer: Infinity, baseYaw: yaw,
      look: new Vector3(), glanceUntil: 0, nextGlance: 0,
    };
    this.chatters.push(c);
    return c;
  }

  // ───────────────────────────── helpers ─────────────────────────────

  private fwd(h: number) {
    return tmp2.set(Math.sin(h), 0, Math.cos(h));
  }

  private right(h: number) {
    return right.set(-Math.cos(h), 0, Math.sin(h));
  }

  /** stall-local point (x across the counter, y up, z towards the shopper) → world */
  private stallPoint(i: number, x: number, y: number, z: number, out = new Vector3()) {
    const s = this.o.stalls[i];
    const tx = s.normal.z, tz = -s.normal.x; // stall local +X
    return out.set(s.front.x + tx * x + s.normal.x * (z - 0.9), y, s.front.z + tz * x + s.normal.z * (z - 0.9));
  }

  /** Short paths around the pool, planters and stationary people. The edges
   * are checked against every obstacle, including narrow gaps between two. */
  private planPath(from: Vector3, to: Vector3, lane: number): Vector3[] {
    const circles = [
      ...this.o.obstacles,
      ...[...this.chatters, ...this.figures].map((a) => ({ c: a.pos, r: a.radius })),
    ].map(({ c, r }) => ({ c, r: Math.min(r + 0.48, c.distanceTo(from) - 0.01, c.distanceTo(to) - 0.01) }));
    const clear = (a: Vector3, b: Vector3) => {
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = dx * dx + dz * dz || 1e-6;
      for (const { c, r } of circles) {
        const x = c.x - a.x, z = c.z - a.z;
        const u = MathUtils.clamp((dx * x + dz * z) / len, 0, 1);
        if ((x - u * dx) ** 2 + (z - u * dz) ** 2 < r * r) return false;
      }
      return true;
    };
    if (clear(from, to)) return [to];
    const points = [from, to];
    for (const { c, r } of circles) {
      const count = r > 1.5 ? 16 : 8;
      for (let i = 0; i < count; i++) {
        const offset = (i + lane) * (2 * Math.PI / count);
        const point = c.clone().addScaledVector(this.fwd(offset), r + 0.36);
        if (point.lengthSq() < this.maxR ** 2) points.push(point);
      }
    }
    const distance = points.map(() => Infinity);
    const prev = points.map(() => -1);
    const visited = new Set<number>();
    distance[0] = 0;
    for (;;) {
      let best = Infinity, at = -1;
      for (let i = 0; i < points.length; i++) {
        if (visited.has(i)) continue;
        const score = distance[i] + points[i].distanceTo(to);
        if (score < best) { best = score; at = i; }
      }
      if (at < 0 || at === 1) break;
      visited.add(at);
      for (let i = 1; i < points.length; i++) {
        if (visited.has(i)) continue;
        const d = distance[at] + points[i].distanceTo(points[at]);
        if (d < distance[i] && clear(points[at], points[i])) {
          prev[i] = at;
          distance[i] = d;
        }
      }
    }
    const path: Vector3[] = [];
    for (let i = 1; i > 0; i = prev[i]) path.unshift(points[i]);
    return path;
  }

  private visitStall(w: Walker, previous = -1): boolean {
    const count = this.o.stalls.length;
    const start = this.rng.int(0, count - 1);
    for (let j = 0; j < count; j++) {
      const i = (start + j) % count;
      if (i === previous || i === this.reservedStall || this.slots[i].size >= 2) continue;
      const free = counterX.map((x, k) => {
        const p = this.stallPoint(i, x, 0, 1.8);
        return !this.slots[i].has(k) && !this.agents.some((a) => a.pos.distanceToSquared(p) < 0.59)
          && this.player.pos.distanceToSquared(p) > 0.88;
      });
      const party = [w, ...w.followers];
      const slots = counterX.map((_, k) => k).filter((k) => party.every((_, n) => free[k + n]));
      if (!slots.length) continue;
      const slot = this.rng.pick(slots);
      party.forEach((member, n) => {
        member.slot = slot + n;
        member.stall = i;
        this.slots[i].add(member.slot);
      });
      const dest = this.stallPoint(i, counterX[slot] + this.rng.range(-0.06, 0.06), 0, this.rng.range(1.74, 1.86));
      const s = this.o.stalls[i];
      w.goalYaw = Math.atan2(-s.normal.x, -s.normal.z);
      w.path = this.planPath(w.pos, dest, w.lane);
      w.timer = this.rng.range(8, 16);
      w.askAt = this.rng.next() < 0.72 ? this.rng.range(1.8, 4.5) : Infinity;
      return true;
    }
    return false;
  }

  private pickDestination(w: Walker) {
    const rng = this.rng;
    const prevStall = w.stall;
    for (const member of [w, ...w.followers]) {
      if (member.stall >= 0) this.slots[member.stall].delete(member.slot);
      member.stall = member.slot = -1;
    }
    w.talked = false;
    w.state = "walk";
    w.stuck = 0;
    const r = rng.next();
    if (r < 0.74 && this.visitStall(w, prevStall)) return;
    if (r < 0.88) {
      // watch the fountain for a moment
      const a = rng.range(-Math.PI, Math.PI);
      const rr = this.poolR + rng.range(0.55, 0.9);
      const dest = new Vector3(Math.sin(a) * rr, 0, Math.cos(a) * rr);
      w.goalYaw = Math.atan2(-dest.x, -dest.z);
      w.path = this.planPath(w.pos, dest, w.lane);
      w.timer = rng.range(3, 7);
    } else {
      // stroll to an open spot and look around
      const a = rng.range(-Math.PI, Math.PI);
      const rr = rng.range(this.poolR + 1.4, this.maxR - 0.8);
      const dest = new Vector3(Math.sin(a) * rr, 0, Math.cos(a) * rr);
      w.goalYaw = null;
      w.path = this.planPath(w.pos, dest, w.lane);
      w.timer = rng.range(2, 5);
    }
  }

  /** Clear the counter during the approach, before the visitor stops behind a shopper. */
  private makeRoom(index: number) {
    if (this.watchedStall !== index) {
      this.watchedStall = index;
      this.approachingUntil = this.time + 3;
    }
    const stall = this.o.stalls[index];
    this.reservedStall = stall && (this.time < this.approachingUntil || this.player.pos.distanceToSquared(stall.front) < 20) ? index : -1;
    if (this.reservedStall < 0) return;
    for (const w of this.walkers) {
      if (w.leader || w.stall !== index) continue;
      const side = w.slot < 2 ? -1 : 1;
      const atCounter = w.pos.distanceToSquared(stall.front) < 3.8;
      if (this.vendors[index].exchange?.customer === w) {
        this.vendors[index].exchange = null;
        w.b.stopTalking?.();
      }
      this.pickDestination(w);
      if (!atCounter) continue;
      // Take a short step toward the nearest clear end of the counter before
      // turning back into the crowd. Leave the space in front of the crates open.
      const exit = this.stallPoint(index, side * 1.72, 0, 2.25);
      if (this.figures.some((f) => f.pos.distanceToSquared(exit) < 0.6))
        this.stallPoint(index, side * 1.72, 0, 2.95, exit);
      w.path = [exit, ...this.planPath(exit, w.path[w.path.length - 1], w.lane)];
      w.asideUntil = this.time + 1.65;
    }
  }

  // ───────────────────────────── update ─────────────────────────────

  update(dt: number, camera: Vector3, currentStall = -1) {
    dt = Math.min(dt, 0.1);
    const P = this.player;
    // The flyover camera is not a pedestrian.
    const walking = camera.y < 2.5;
    if (walking) P.pos.set(camera.x, 0, camera.z);
    else P.pos.set(0, 0, this.maxR + 20);
    if (!P.init) P.prev.copy(P.pos);
    P.vel.copy(P.pos).sub(P.prev).multiplyScalar(1 / Math.max(dt, 1e-3));
    if (P.vel.length() > 6) P.vel.setLength(6);
    P.prev.copy(P.pos);
    P.init = walking;
    const eye = camera;

    this.time += dt;
    this.makeRoom(currentStall);
    this.updateVendors(dt, eye);
    this.updateChatters(dt, eye);
    this.updateFigures(dt, eye);
    for (const w of this.walkers) this.updateWalker(w, dt, eye);
    this.resolveOverlaps(walking);

    for (const a of this.agents) {
      a.b.root.rotation.y = a.heading;
      a.b.speed = a.speed;
      a.b.turn = a.angVel;
      a.b.update(dt, eye);
    }
  }

  private turnTowards(a: Agent, yaw: number, dt: number, maxRate: number) {
    const diff = wrap(yaw - a.heading);
    const want = MathUtils.clamp(diff * 3.2, -maxRate, maxRate);
    a.angVel += (want - a.angVel) * Math.min(1, dt * 7);
    a.heading = wrap(a.heading + a.angVel * dt);
    return diff;
  }

  private updateVendors(dt: number, eye: Vector3) {
    const P = this.player;
    for (const [i, v] of this.vendors.entries()) {
      const dPlayer = Math.hypot(P.pos.x - v.pos.x, P.pos.z - v.pos.z);
      const toPlayer = Math.atan2(P.pos.x - v.pos.x, P.pos.z - v.pos.z);
      const inFront = Math.abs(wrap(toPlayer - v.baseYaw)) < 1.5;
      const near = dPlayer < (i === this.reservedStall ? 5.3 : 3.8) && inFront;
      const exchange = v.exchange;
      if (exchange) {
        const { customer, replyAt, end, answering } = exchange;
        if (this.time >= end || customer.state !== "browse") {
          v.exchange = null;
          v.actTimer = this.rng.range(4, 8);
        } else if (!answering && this.time >= replyAt) {
          exchange.answering = true;
          v.b.act(this.rng.next() < 0.6 ? "present" : "talk", end - this.time);
          customer.b.act("listen", end - this.time);
        }
      }
      const shopper = v.exchange?.customer ?? this.walkers.find((w) => w.stall === i && w.state === "browse" && !w.leader);
      // Finish a response before acknowledging the next visitor.
      let focus: Vector3 | null = null;
      if (near && !v.exchange) focus = eye;
      else if (shopper) {
        focus = v.look.set(shopper.pos.x, shopper.head, shopper.pos.z);
        if (v.exchange?.answering && this.time < v.exchange.replyAt + 1.15)
          this.stallPoint(i, counterX[shopper.slot], 0.95, 0.48, focus);
      } else if (dPlayer < 5 && inFront) focus = eye;
      let goal = v.baseYaw;
      if (focus) {
        const want = Math.atan2(focus.x - v.pos.x, focus.z - v.pos.z);
        goal = v.baseYaw + MathUtils.clamp(wrap(want - v.baseYaw), -0.95, 0.95);
      }
      this.turnTowards(v, goal, dt, 1.3);
      v.b.lookTarget = focus;
      // greet the visitor as they arrive
      v.greetCool -= dt;
      v.nearTime = near ? v.nearTime + dt : 0;
      if (v.exchange) continue;
      if (v.nearTime > 0.35 && v.nearTime < 3 && v.greetCool <= 0 && !v.b.busy()) {
        v.b.act(this.rng.next() < 0.65 ? "wave" : "present", 3.6);
        v.greetCool = this.rng.range(22, 38);
        v.actTimer = this.rng.range(7, 11);
      }
      v.actTimer -= dt;
      if (v.actTimer <= 0 && !v.b.busy()) {
        v.actTimer = this.rng.range(6, 13);
        if (near) v.b.act(this.rng.next() < 0.7 ? "present" : "talk", this.rng.range(3.5, 6));
        else if (!focus && this.rng.next() < 0.35) v.b.act("look");
      }
    }
  }

  private updateFigures(dt: number, eye: Vector3) {
    const P = this.player;
    for (const f of this.figures) {
      const dPlayer = Math.hypot(P.pos.x - f.pos.x, P.pos.z - f.pos.z);
      const toPlayer = Math.atan2(P.pos.x - f.pos.x, P.pos.z - f.pos.z);
      const inFront = Math.abs(wrap(toPlayer - f.baseYaw)) < 1.7;
      const speaking = this.time < f.speakUntil;
      const attentive = speaking || (dPlayer < 5 && inFront);
      f.b.lookTarget = attentive ? eye : null;
      if (!f.seated) {
        const goal = attentive ? f.baseYaw + MathUtils.clamp(wrap(toPlayer - f.baseYaw), -0.85, 0.85) : f.baseYaw;
        this.turnTowards(f, goal, dt, 1.1);
      }
    }
  }

  /** A historical figure turns to the visitor and speaks for `seconds`. */
  speak(id: string, seconds: number) {
    const f = this.figures.find((x) => x.id === id);
    if (!f) return;
    f.speakUntil = this.time + seconds;
    f.b.act("talk", seconds);
  }

  /** Stop speaking early (card closed). */
  hush(id: string) {
    const f = this.figures.find((x) => x.id === id);
    if (f) {
      f.speakUntil = 0;
      f.b.stopTalking?.();
    }
  }

  /** World position + root of each figure (for click targets). */
  figureRoots() {
    return this.figures.map((f) => ({ id: f.id, root: f.b.root, seated: f.seated }));
  }

  private updateChatters(dt: number, eye: Vector3) {
    const P = this.player;
    for (const c of this.chatters) {
      const p = c.partner!;
      const dPlayer = Math.hypot(P.pos.x - c.pos.x, P.pos.z - c.pos.z);
      // the listener glances at a visitor who stops right next to them; otherwise eyes on the partner
      const listening = c.turnTimer !== Infinity;
      if (listening && dPlayer < 2.4 && this.time > c.nextGlance) {
        c.glanceUntil = this.time + this.rng.range(0.55, 1.2);
        c.nextGlance = this.time + this.rng.range(9, 17);
      }
      c.b.lookTarget = listening && this.time < c.glanceUntil ? eye : c.look.set(p.pos.x, p.head, p.pos.z);
      c.turnTimer -= dt;
      if (c.turnTimer <= 0) {
        const dur = this.rng.range(4, 9);
        c.b.act("talk", dur);
        p.b.act("listen", dur);
        p.turnTimer = dur + this.rng.range(0.3, 1.2);
        c.turnTimer = Infinity;
      }
      this.turnTowards(c, c.baseYaw, dt, 1);
    }
  }

  private updateWalker(w: Walker, dt: number, eye: Vector3) {
    w.lastPos.copy(w.pos);
    const L = w.leader;
    let dest: Vector3 | null = null;
    let arriveSpeed = w.maxSpeed;

    if (L) {
      // companion: keep beside the leader (a little behind when walking)
      const walking = L.state === "walk";
      const fh = L.heading;
      dest = w.beside.copy(L.pos).addScaledVector(this.right(fh), 0.71 * w.side);
      if (walking) dest.addScaledVector(this.fwd(fh), -0.17);
      if (L.state === "browse" && w.slot >= 0) this.stallPoint(w.stall, counterX[w.slot], 0, 1.82, dest);
      const d = dest.distanceTo(w.pos);
      arriveSpeed = MathUtils.clamp(L.speed + d * 1.6, 0, w.maxSpeed * 1.35);
      const settled = !walking && d < (w.state === "walk" ? 0.22 : 0.44);
      if (settled && w.state !== L.state) w.nextLook = 0;
      w.state = settled ? L.state : "walk";
      w.goalYaw = settled ? L.goalYaw ?? L.heading : null;
      if (settled) dest = null;
    } else if (w.state === "walk") {
      const threshold = this.time < w.asideUntil ? 0.25 : 0.48;
      while (w.path.length > 1 && w.path[0].distanceToSquared(w.pos) < threshold * threshold) w.path.shift();
      dest = w.path[0] || null;
      if (dest) {
        const d = Math.hypot(dest.x - w.pos.x, dest.z - w.pos.z);
        const last = w.path.length === 1;
        if (last) arriveSpeed = Math.min(w.maxSpeed, d * 1.65);
        for (const companion of w.followers) {
          // A parent waits if a planter or a passer-by separates the pair.
          const gap = companion.pos.distanceTo(w.pos);
          arriveSpeed *= 1 - 0.92 * MathUtils.smoothstep(gap, 1.05, 2.05);
        }
        if (last && (d < 0.21 || (d < 0.5 && w.stuck > 1.2))) {
          w.path = [];
          dest = null;
          w.state = w.stall >= 0 ? "browse" : "linger";
          w.nextLook = 0;
          w.stuck = 0;
        }
      } else w.state = "linger";
    } else {
      // browsing or lingering
      w.timer -= dt;
      if (w.timer <= 0 && !w.b.busy()) this.pickDestination(w);
    }

    // ── steering
    const desired = w.desired.set(0, 0, 0);
    if (dest) {
      tmp.copy(dest).sub(w.pos);
      tmp.y = 0;
      const d = tmp.length();
      if (d > 1e-3) desired.copy(tmp).multiplyScalar(Math.min(arriveSpeed, w.maxSpeed * 1.3) / d);
    }
    const moving = desired.lengthSq() > 0.0004;
    if (moving) this.avoid(w, desired);
    const dlen = desired.length();
    let goalHeading = w.heading;
    if (dlen > 0.05) goalHeading = Math.atan2(desired.x, desired.z);
    else if (w.goalYaw != null) {
      goalHeading = w.goalYaw;
      const vendor = this.vendors[w.stall];
      if (vendor?.exchange?.customer === w) {
        const yaw = Math.atan2(vendor.pos.x - w.pos.x, vendor.pos.z - w.pos.z);
        goalHeading += MathUtils.clamp(wrap(yaw - goalHeading), -0.84, 0.84);
      }
    }
    const maxTurn = MathUtils.lerp(2.6, 1.5, MathUtils.clamp(w.speed / 1.2, 0, 1));
    const diff = this.turnTowards(w, goalHeading, dt, maxTurn);
    const targetSpeed = dlen > 0.05 ? Math.min(dlen, w.maxSpeed * 1.3) * MathUtils.clamp(Math.cos(diff) * 1.25, 0, 1) : 0;
    const accel = targetSpeed > w.speed ? (this.time < w.asideUntil ? 1.55 : 0.95) : 1.9;
    w.speed = targetSpeed > w.speed ? Math.min(targetSpeed, w.speed + accel * dt) : Math.max(targetSpeed, w.speed - accel * dt);
    const f = this.fwd(w.heading);
    w.vel.copy(f).multiplyScalar(w.speed);
    w.pos.addScaledVector(w.vel, dt);
    // Measure progress toward the waypoint. Circling a blocked counter is
    // still being stuck even when the feet are moving at full speed.
    if (w.state === "walk" && dest && w.pos.distanceTo(dest) >= w.lastPos.distanceTo(dest) - 0.09 * dt) w.stuck += dt;
    else w.stuck = Math.max(0, w.stuck - dt);
    if (!L && w.stuck > 6) {
      w.stuck = 0;
      this.pickDestination(w);
    }
    // ── attention
    this.walkerGaze(w, dt, eye);
  }

  /** Predictive (time-to-collision) avoidance + separation + obstacle and boundary forces. */
  private avoid(w: Walker, desired: Vector3) {
    const P = this.player;
    const consider = (pos: Vector3, vel: Vector3, r: number, weight: number) => {
      const rx = pos.x - w.pos.x, rz = pos.z - w.pos.z;
      const dist = Math.hypot(rx, rz);
      if (dist > 4 || dist < 1e-4) return;
      const minD = w.radius + r + 0.22;
      if (dist < minD) {
        const k = ((minD - dist) / minD) * 2.2 * weight;
        desired.x -= (rx / dist) * k;
        desired.z -= (rz / dist) * k;
      }
      const vx = vel.x - w.vel.x, vz = vel.z - w.vel.z;
      const vv = vx * vx + vz * vz;
      if (vv < 1e-4) return;
      const t = -(rx * vx + rz * vz) / vv;
      if (t <= 0 || t > 2.6) return;
      const cx = rx + vx * t, cz = rz + vz * t;
      const cd = Math.hypot(cx, cz);
      if (cd >= minD + 0.15) return;
      const urgency = ((minD + 0.15 - cd) / (minD + 0.15)) * (1 - t / 2.6) * 1.7 * weight;
      let ax: number, az: number;
      if (cd > 0.02) {
        ax = -cx / cd;
        az = -cz / cd;
      } else {
        // dead ahead: pass on the right
        const rgt = this.right(w.heading);
        ax = rgt.x;
        az = rgt.z;
      }
      // a slight keep-right bias for head-on encounters
      const headOn = (rx * w.vel.x + rz * w.vel.z) > 0 && (vel.x * w.vel.x + vel.z * w.vel.z) < 0;
      if (headOn) {
        const rgt = this.right(w.heading);
        ax += rgt.x * 0.5;
        az += rgt.z * 0.5;
      }
      desired.x += ax * urgency;
      desired.z += az * urgency;
    };
    for (const o of this.agents) {
      if (o === (w as Agent) || o === (w.leader as Agent) || (w.followers as Agent[]).includes(o)) continue;
      consider(o.pos, o.vel, o.radius, 1);
    }
    consider(P.pos, P.vel, 0.35, 1.3);
    // Keep moving pedestrians out of the visitor's view of the crates, too.
    const stall = this.o.stalls[this.reservedStall];
    if (stall) {
      const n = stall.normal;
      const dx = w.pos.x - stall.front.x, dz = w.pos.z - stall.front.z;
      const depth = dx * n.x + dz * n.z;
      const lateral = dx * n.z - dz * n.x;
      const viewer = tmp.subVectors(P.pos, stall.front).dot(n);
      const end = MathUtils.clamp(viewer, 1.75, 4);
      if (depth < end && Math.abs(lateral) < 1.55) {
        const k = Math.sign(lateral || w.side) * (1.55 - Math.abs(lateral)) * 1.25;
        desired.x += n.z * k + n.x * 0.96;
        desired.z += -n.x * k + n.z * 0.96;
      }
    }
    for (const ob of this.o.obstacles) {
      const dx = w.pos.x - ob.c.x, dz = w.pos.z - ob.c.z;
      const d = Math.hypot(dx, dz);
      const m = ob.r + w.radius + 0.35;
      if (d < m && d > 1e-4) {
        const k = ((m - d) / m) * 2.5;
        desired.x += (dx / d) * k;
        desired.z += (dz / d) * k;
      }
    }
    const r = Math.hypot(w.pos.x, w.pos.z);
    if (r > this.maxR - 0.5) {
      const k = (r - (this.maxR - 0.5)) * 2;
      desired.x -= (w.pos.x / r) * k;
      desired.z -= (w.pos.z / r) * k;
    }
  }

  private keepInside(a: Agent) {
    const r = Math.hypot(a.pos.x, a.pos.z);
    if (r > this.maxR) {
      a.pos.x *= this.maxR / r;
      a.pos.z *= this.maxR / r;
    }
    for (const ob of this.o.obstacles) {
      const dx = a.pos.x - ob.c.x, dz = a.pos.z - ob.c.z;
      const d = Math.hypot(dx, dz);
      const m = ob.r + a.radius;
      if (d < m && d > 1e-4) {
        a.pos.x = ob.c.x + (dx / d) * m;
        a.pos.z = ob.c.z + (dz / d) * m;
      }
    }
  }

  /** People never interpenetrate: push overlapping walkers apart (static people don't move). */
  private resolveOverlaps(includePlayer: boolean) {
    // Visit each pair once, splitting the correction only when both can move.
    // Re-project onto the walkable paving after resolving a crowded corner.
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (let i = 0; i < this.walkers.length; i++) {
        const w = this.walkers[i];
        this.keepInside(w);
        for (let j = i + 1; j < this.agents.length + Number(includePlayer); j++) {
          const other = this.agents[j];
          const pos = other?.pos ?? this.player.pos;
          const dx = w.pos.x - pos.x, dz = w.pos.z - pos.z;
          const min = w.radius + (other?.radius ?? 0.33);
          if (dx * dx + dz * dz >= min * min) continue;
          const d = Math.hypot(dx, dz);
          const movable = j < this.walkers.length;
          const push = (min - d) * (movable ? 0.5 : 1);
          const x = d > 1e-5 ? dx / d : Math.cos(w.heading);
          const z = d > 1e-5 ? dz / d : -Math.sin(w.heading);
          w.pos.x += x * push;
          w.pos.z += z * push;
          if (movable) {
            pos.x -= x * push;
            pos.z -= z * push;
          }
          moved = moved || push > 1e-4;
        }
      }
      if (!moved) break;
    }
    for (const w of this.walkers) {
      this.keepInside(w);
      // Do not play a full walking stride when blocked by another person.
      if (w.speed > 0) {
        const travel = tmp.subVectors(w.pos, w.lastPos).dot(this.fwd(w.heading));
        if (travel <= 0) w.speed = 0;
        w.vel.copy(this.fwd(w.heading)).multiplyScalar(w.speed);
      }
    }
  }

  private walkerGaze(w: Walker, dt: number, eye: Vector3) {
    const rng = this.rng;
    const P = this.player;
    w.glanceCool -= dt;
    w.glanceT -= dt;
    const dPlayer = Math.hypot(P.pos.x - w.pos.x, P.pos.z - w.pos.z);
    const ang = Math.abs(wrap(Math.atan2(P.pos.x - w.pos.x, P.pos.z - w.pos.z) - w.heading));
    if (w.glanceCool <= 0 && dPlayer < 4.2 && ang < 1.2) {
      w.glanceT = rng.range(1.1, 2.4);
      w.glanceCool = rng.range(7, 14);
    }
    if (w.glanceT > 0 && this.vendors[w.stall]?.exchange?.customer !== w) {
      w.b.lookTarget = eye;
      return;
    }
    if (w.state === "browse" && w.stall >= 0) {
      const i = w.stall;
      const v = this.vendors[i];
      // A shopper inspects the crates, asks a question, then listens while the
      // seller points out the produce. One conversation per stall at a time.
      w.askAt -= dt;
      if (!w.talked && !w.leader && w.askAt <= 0 && !w.b.busy() && !v.exchange && !v.b.busy() && !v.nearTime) {
        w.talked = true;
        const question = rng.range(2, 3.4);
        const replyAt = this.time + question + rng.range(0.25, 0.58);
        const end = replyAt + rng.range(2.6, 4.1);
        v.exchange = { customer: w, replyAt, end, answering: false };
        w.b.act("talk", question);
        v.b.act("listen", question);
        w.timer = Math.max(w.timer, end - this.time + rng.range(1.7, 3.4));
      }
      if (v.exchange?.customer === w) {
        const elapsed = this.time - v.exchange.replyAt;
        w.b.lookTarget = elapsed > 0.45 && elapsed < 1.75
          ? this.stallPoint(i, counterX[w.slot], 0.94, 0.48, w.look)
          : w.look.set(v.pos.x, v.head, v.pos.z);
        w.nextLook = 0;
        return;
      }
      w.nextLook -= dt;
      if (w.nextLook <= 0) {
        // eyes wander across the crates nearest to us
        const xs = [-1.17, -0.39, 0.39, 1.17];
        const base = w.slot >= 0 ? w.slot : 1;
        const k = MathUtils.clamp(base + rng.int(-1, 1), 0, 3);
        const upper = rng.next() < 0.4;
        this.stallPoint(i, xs[k] + rng.range(-0.2, 0.2), upper ? 1.1 : 0.86, upper ? -0.05 : 0.55, w.look);
        w.nextLook = rng.range(1.2, 2.8);
        if (w.leader && rng.next() < 0.3) w.look.set(w.leader.pos.x, w.leader.head, w.leader.pos.z);
      }
      w.b.lookTarget = w.look;
      return;
    }
    if (w.state === "linger") {
      w.nextLook -= dt;
      if (w.nextLook <= 0) {
        const r = rng.next();
        if (r < 0.45) w.look.set(rng.range(-0.3, 0.3), rng.range(0.6, 1.4), rng.range(-0.3, 0.3)); // the fountain
        else if (r < 0.65) w.look.set(0, 12, -(this.o.plazaRadius + 15)); // the dome
        else w.look.set(w.pos.x + rng.range(-4, 4), 1.5, w.pos.z + rng.range(-4, 4));
        w.nextLook = rng.range(1.5, 3.5);
        if (!w.b.busy() && rng.next() < 0.15) w.b.act("look");
      }
      w.b.lookTarget = w.b.busy() ? null : w.look;
      return;
    }
    // walking: mostly look where we go, glance at stalls we pass
    w.nextLook -= dt;
    if (w.nextLook <= 0) {
      w.nextLook = rng.range(1.4, 3.2);
      let best = -1, bd = 3.2;
      this.o.stalls.forEach((s, i) => {
        const d = Math.hypot(s.front.x - w.pos.x, s.front.z - w.pos.z);
        if (d < bd) (bd = d), (best = i);
      });
      if (best >= 0 && rng.next() < 0.55) this.stallPoint(best, rng.range(-1.2, 1.2), 0.9, 0.5, w.look);
      else if (w.leader && rng.next() < 0.4) w.look.set(w.leader.pos.x, w.leader.head, w.leader.pos.z);
      else w.look.set(NaN, 0, 0);
    }
    w.b.lookTarget = Number.isNaN(w.look.x) ? null : w.look;
  }

  /** Characters to raycast-ignore / dispose. */
  all(): Object3D[] {
    return this.agents.map((a) => a.b.root);
  }

  /** Positions the shopper should not walk through. */
  colliders(): Vector3[] {
    return this.positions;
  }

  dispose() {
    this.agents.forEach((a) => a.b.dispose());
  }
}
