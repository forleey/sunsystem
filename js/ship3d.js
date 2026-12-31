// Compact battleship, metric authored hull and flight-driven propulsion.
import * as THREE from 'three';
import { toRender } from './scene.js?v=116';
import { C_KMS } from './data.js?v=116';
import { loadAuthoredModel, assetUrl, releaseModel } from './models.js?v=116';
import { SHIP } from './ship_contract.js?v=116';
import { resolveAnchors, ShipFX } from './ship_effects.js?v=116';
import { makeProxy } from './vesper_proxy.js?v=116';
import { WarpFX } from './warp_effects.js?v=116';

export function fromRender(v, out) {
  return out.set(v.x, -v.z, v.y);
}

export const GLOW_TEX = (() => {
  const n = 128,
    data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = Math.hypot((x - (n - 1) / 2) / ((n - 1) / 2), (y - (n - 1) / 2) / ((n - 1) / 2));
      const i = (y * n + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(255 * Math.exp(-r * r * 3.4) * Math.max(0, 1 - r));
    }
  const texture = new THREE.DataTexture(data, n, n);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
})();

export class ShipView {
  constructor(scene, sim, { modelUrl = assetUrl('vesper') } = {}) {
    this.sim = sim;
    this.grp = new THREE.Group();
    this.quat = this.grp.quaternion;
    scene.add(this.grp);
    this.anchors = resolveAnchors(SHIP);
    this.fwd = new THREE.Vector3();
    this.tmp = new THREE.Vector3();
    this.tmpV = new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.alpha = new THREE.Vector3();
    this._rot = new THREE.Quaternion();
    this._target = new THREE.Quaternion();
    this._axis = new THREE.Vector3();
    this._prevQuat = new THREE.Quaternion();
    this._externalRate = new THREE.Vector3();
    this._prevExternalRate = new THREE.Vector3();
    this._autoRate = new THREE.Vector3();
    this._beforeAuto = new THREE.Quaternion();
    this._seenPose = false;
    this.glow = 0;
    this.selfGlow = 1;
    this.exhaustMul = 0.84;
    this.exhaustColor = new THREE.Color(0x8effca);
    this.grilles = [];
    this.muzzles = {};
    for (const [name, position] of Object.entries(this.anchors.muzzles)) {
      const anchor = new THREE.Object3D();
      anchor.name = name;
      anchor.position.copy(position);
      this.grp.add(anchor);
      this.muzzles[name] = anchor;
    }
    this.lamp = new THREE.PointLight(0x68fff0, 0, 0.045, 2);
    this.lamp.position.copy(this.anchors.engines[0].pos);
    this.grp.add(this.lamp);
    this.selfLit = new THREE.PointLight(0xabcdda, 0.000093, 0.06, 2);
    this.selfLit.position.set(0, 0.014, 0);
    this.grp.add(this.selfLit);
    this.fallback = makeProxy(this.anchors);
    this.grp.add(this.fallback);
    this.effects = new ShipFX({ parent: this.grp, anchors: this.anchors, glowTex: GLOW_TEX });
    this.warp = new WarpFX({ parent: this.grp, lengthKm: this.anchors.lengthKm });
    this.ready = modelUrl
      ? loadAuthoredModel(modelUrl, { yaw: 0, finish: true })
          .then((model) => {
            if (this.disposed) {
              this.disposeModel(model);
              return { loaded: false };
            }
            this.model = model;
            model.traverse((n) => {
              const m = n.material;
              if (n.isMesh && (m.name === 'jade' || m.name === 'glint')) this.grilles.push(m);
            });
            this.fallback.visible = false;
            this.grp.add(model);
            return { loaded: true, url: modelUrl };
          })
          .catch((error) => {
            console.warn('Vesper is using the lightweight hull', error);
            return { loaded: false, error: String(error), url: modelUrl };
          })
      : Promise.resolve({ loaded: false });
  }

  resetMotion() {
    this._seenPose = false;
    this._prevExternalRate.setScalar(0);
    this.angVel.setScalar(0);
    this.alpha.setScalar(0);
  }

  update(focusPos, camera, dtWall, keys, shipG) {
    this.steer(dtWall, keys, shipG);
    this.place(focusPos, dtWall);
  }

  steer(dtWall, keys, shipG) {
    const ship = this.sim.ship,
      dt = Math.max(0, Math.min(dtWall, 0.05));
    const av = this.angVel;
    this.alpha.set(0, 0, 0);
    if (dt > 0) {
      // Mouse steering changes quat in main. Its angular acceleration also drives RCS.
      if (this._seenPose && !ship.autopilot) {
        this._rot.copy(this._prevQuat).invert().multiply(this.quat).normalize();
        if (this._rot.w < 0) this._rot.set(-this._rot.x, -this._rot.y, -this._rot.z, -this._rot.w);
        const sin = Math.hypot(this._rot.x, this._rot.y, this._rot.z);
        const scale = sin > 1e-8 ? (2 * Math.atan2(sin, this._rot.w)) / (sin * dt) : 0;
        this._externalRate.set(this._rot.x, this._rot.y, this._rot.z).multiplyScalar(scale);
        this.alpha
          .copy(this._externalRate)
          .sub(this._prevExternalRate)
          .multiplyScalar(1 / dt);
        this._prevExternalRate.copy(this._externalRate);
      }
      const ix =
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      const iy =
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) -
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
      const iz = (keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0);
      for (let i = 0; i < 3; i++) {
        const input = i === 0 ? ix : i === 1 ? iy : iz;
        const old = av.getComponent(i),
          max = i === 2 ? 2.3 : 1.5;
        const rate = input ? THREE.MathUtils.clamp(old + input * 9.5 * dt, -max, max) : old * Math.exp(-9 * dt);
        av.setComponent(i, Math.abs(rate) < 1e-4 ? 0 : rate);
        this.alpha.setComponent(i, this.alpha.getComponent(i) + (av.getComponent(i) - old) / dt);
        this._axis.set(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0);
        this.quat.multiply(this._rot.setFromAxisAngle(this._axis, av.getComponent(i) * dt));
      }
    }
    this.fwd.set(0, 0, -1).applyQuaternion(this.quat);
    if (!ship.autopilot) {
      this._autoRate.set(0, 0, 0);
      const maxV = ship.drive?.limit ?? Math.max(1e-6, shipG * C_KMS);
      ship.maxV = maxV;
      if (keys.has('Space')) {
        ship.braking = false;
        ship.thrustAcc = ship.drive?.acceleration ?? maxV / 10;
        fromRender(this.fwd, ship.thrustDir).norm();
        ship.throttle = Math.min(1, (ship.drive?.relative.len() ?? ship.speed()) / maxV);
      } else {
        if (ship.thrustAcc > 0) ship.braking = true;
        ship.thrustAcc = 0;
        if (!ship.braking) ship.throttle = 0;
      }
    } else {
      av.set(0, 0, 0);
      this._prevExternalRate.set(0, 0, 0);
      this._beforeAuto.copy(this.quat);
      toRender(ship.thrustDir, this.tmp).normalize();
      if (this.tmp.lengthSq() > 0) {
        this._target.setFromUnitVectors(this._axis.set(0, 0, -1), this.tmp);
        this.quat.slerp(this._target, 1 - Math.exp(-2.5 * dt));
      }
      if (dt > 0) {
        this._rot.copy(this._beforeAuto).invert().multiply(this.quat).normalize();
        if (this._rot.w < 0) this._rot.set(-this._rot.x, -this._rot.y, -this._rot.z, -this._rot.w);
        const sin = Math.hypot(this._rot.x, this._rot.y, this._rot.z);
        const scale = sin > 1e-8 ? (2 * Math.atan2(sin, this._rot.w)) / (sin * dt) : 0;
        this._externalRate.set(this._rot.x, this._rot.y, this._rot.z).multiplyScalar(scale);
        this.alpha
          .copy(this._externalRate)
          .sub(this._autoRate)
          .multiplyScalar(1 / dt);
        this._autoRate.copy(this._externalRate);
      }
    }
    this._prevQuat.copy(this.quat);
    this._seenPose = true;
  }

  place(focusPos, dtWall, shelter = 0) {
    const ship = this.sim.ship,
      dt = Math.max(0, Math.min(dtWall, 0.05));
    this.tmpV.set(ship.pos.x - focusPos.x, ship.pos.y - focusPos.y, ship.pos.z - focusPos.z);
    toRender(this.tmpV, this.grp.position);
    const target = ship.thrustAcc > 0 && !ship.braking ? Math.max(0.18, ship.throttle) : 0;
    this.glow += (target - this.glow) * (1 - Math.exp(-(target > this.glow ? 6 : 2.2) * dt));
    this.warp.update(dtWall);
    this.effects.setDrive(this.warp.drive);
    const idle = this.selfGlow * (1 - 0.87 * shelter);
    for (const m of this.grilles) m.emissiveIntensity = m.userData.ratedGlow * idle;
    this.effects.update({
      dt,
      glow: this.glow,
      alpha: this.alpha,
      braking: ship.braking,
      brakeLevel: ship.throttle,
      mul: this.exhaustMul * (1 - 0.93 * shelter),
      tint: this.exhaustColor,
      phase: performance.now() / 1000,
    });
    this.lamp.intensity = this.glow * 0.000015;
  }

  disposeModel(root) {
    releaseModel(root);
  }
  dispose() {
    this.disposed = true;
    this.effects.dispose();
    this.warp.dispose();
    for (const mesh of this.fallback.children) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    if (this.model) this.disposeModel(this.model);
    this.grp.removeFromParent();
  }
}
