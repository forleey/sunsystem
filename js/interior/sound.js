// Distance-dependent ventilation and pneumatic hatches. All sources feed
// the game's existing effects bus. Turning round before a door reaches its
// stop cancels the outstanding latch, including when leaving the interior.
const FAN_LEVEL = 0.18; // fan gain when standing at the drive core
const FAN_TAU = 0.25; // seconds, distance follow of the fan gain

// An offline render is scheduled before the context starts processing.
const available = (ctx) => ctx?.state === 'running' || typeof ctx?.startRendering === 'function';
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
function dist(a, b) {
  const dx = a.x - b.x,
    dy = a.y - b.y,
    dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export class InteriorSound {
  constructor({ sfx }) {
    this.sfx = sfx;
    this.boarded = false;
    this.fan = null; // { g } once built
    this.motors = new Map();
  }

  // Level for the shared engine bed: while boarded the hull carries a floor
  // hum that rises with throttle, never below what the thrust envelope asks.
  // Pure function, no audio. Uses the boarded flag from the last update().
  hum(throttle, engEnv) {
    return this.boarded ? Math.max(engEnv, 0.12 + 0.55 * clamp01(throttle)) : engEnv;
  }

  update({ boarded, eye, core }) {
    if (!boarded) {
      if (this.boarded) this.stop();
      return;
    }
    this.boarded = true;
    if (eye && core) {
      const d = dist(eye, core) / 6;
      this._fanLevel(FAN_LEVEL / (1 + d * d));
    }
  }

  // Looping noise through a bandpass (the air) over a 48 Hz sine (the motor),
  // both under one gain that an LFO wobbles by 25 % at 0.35 Hz.
  _buildFan(ctx) {
    const s = this.sfx;
    const noise = s._noise(2);
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420;
    bp.Q.value = 1.2;
    const ng = ctx.createGain();
    ng.gain.value = 0.7;
    const motor = ctx.createOscillator();
    motor.type = 'sine';
    motor.frequency.value = 48;
    const mg = ctx.createGain();
    mg.gain.value = 0.5;
    const wob = ctx.createGain();
    wob.gain.value = 1; // LFO adds +-0.25 to this
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.35;
    const depth = ctx.createGain();
    depth.gain.value = 0.25;
    lfo.connect(depth);
    depth.connect(wob.gain);
    const g = ctx.createGain();
    g.gain.value = 0; // distance gain
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(wob);
    motor.connect(mg);
    mg.connect(wob);
    wob.connect(g);
    g.connect(s.out);
    noise.start();
    motor.start();
    lfo.start();
    this.fan = { g };
  }

  _fanLevel(level) {
    try {
      if (!this.fan) {
        if (!level || !available(this.sfx.ctx)) return;
        this._buildFan(this.sfx.ctx);
      }
      this.fan.g.gain.setTargetAtTime(level, this.sfx.ctx.currentTime, FAN_TAU);
    } catch {}
  }

  hatch(id, opening, distance, seconds, pan = 0) {
    try {
      this.motors.get(id)?.cancel();
      const s = this.sfx,
        ctx = s.ctx;
      if (distance > 4 || seconds < 0.03 || !available(ctx)) return;
      const now = ctx.currentTime,
        level = 0.13 / (1 + 0.48 * distance * distance);
      const bus = ctx.createGain();
      const panner = ctx.createStereoPanner?.();
      if (panner) {
        panner.pan.value = Math.max(-0.9, Math.min(0.9, pan));
        bus.connect(panner).connect(s.out);
      } else bus.connect(s.out);
      const hiss = s._noise(seconds + 0.08),
        band = ctx.createBiquadFilter(),
        air = ctx.createGain();
      band.type = 'bandpass';
      band.Q.value = 1.21;
      band.frequency.setValueAtTime(opening ? 482 : 1473, now);
      band.frequency.exponentialRampToValueAtTime(opening ? 1542 : 326, now + seconds);
      s._env(air, now, 0.046, level, seconds);
      hiss.connect(band).connect(air).connect(bus);
      hiss.start(now);
      const clunk = ctx.createOscillator(),
        latch = ctx.createGain();
      const stop = now + seconds;
      clunk.type = 'triangle';
      clunk.frequency.setValueAtTime(171, stop);
      clunk.frequency.exponentialRampToValueAtTime(43, stop + 0.12);
      s._env(latch, stop, 0.004, level * (opening ? 0.81 : 1.36), 0.17);
      clunk.connect(latch).connect(bus);
      clunk.start(stop);
      clunk.stop(stop + 0.2);
      const motor = {
        cancel: () => {
          this.motors.delete(id);
          const t = ctx.currentTime;
          bus.gain.setTargetAtTime(0, t, 0.006);
          hiss.stop(t + 0.04);
          clunk.stop(t + 0.04);
        },
      };
      this.motors.set(id, motor);
      clunk.onended = () => {
        if (this.motors.get(id) === motor) this.motors.delete(id);
        bus.disconnect();
        panner?.disconnect();
      };
    } catch {}
  }

  stop() {
    this.boarded = false;
    this._fanLevel(0);
    for (const motor of this.motors.values()) motor.cancel();
  }
}
