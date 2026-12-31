// The leaves, sensors and collision volumes all use the same local travel.
// The room's positive local X may be either direction along ship X or Z.
export class SlidingDoor {
  constructor(spec) {
    this.spec = spec;
    this.progress = 0;
    this.target = 0;
    this.clearTime = 0;
    this.normal = spec.slide === 'x' ? 'z' : 'x';
    this.solids = [-1, 1].map((sign) => ({ sign, tag: spec.id + ' sliding door', min: {}, max: {} }));
    this.pose();
  }
  get open() {
    return this.progress >= 1;
  }
  sensed(player, margin, reach) {
    const { center, width, slide } = this.spec;
    return (
      !!player &&
      Math.abs(player[slide] - center[slide]) < width / 2 + margin &&
      Math.abs(player[this.normal] - center[this.normal]) < reach
    );
  }
  nearby(player) {
    // Separate opposing sensors. Passing down the centre of the passage
    // won't throw open every door at once.
    return this.sensed(player, this.target ? 0.31 : 0.12, this.target ? 1.31 : 1.13);
  }
  occupied(player) {
    return this.sensed(player, 0.34, 0.49);
  }
  update(dt, player) {
    const elapsed = Math.max(0, Math.min(dt, 0.24));
    const previous = this.target;
    if (this.nearby(player) || this.occupied(player)) {
      this.clearTime = this.spec.delay;
      this.target = 1;
    } else {
      this.clearTime = Math.max(0, this.clearTime - elapsed);
      if (!this.clearTime) this.target = 0;
    }
    if (previous !== this.target) this.onMotor?.(this.target, this.progress);
    if (this.progress === this.target) return false;
    this.progress = Math.max(
      0,
      Math.min(1, this.progress + ((this.target ? 1 : -1) * elapsed) / this.spec.seconds)
    );
    this.pose();
    return true;
  }
  pose() {
    const { center: c, width: w, height: h, depth: d, travel, slide, sign } = this.spec;
    const eased = this.progress * this.progress * (3 - 2 * this.progress);
    this.shift = travel * eased;
    for (const s of this.solids) {
      const mid = c[slide] + sign * s.sign * (w * 0.25 + this.shift);
      s.min[slide] = mid - w * 0.25;
      s.max[slide] = mid + w * 0.25;
      s.min.y = c.y - h * 0.5;
      s.max.y = c.y + h * 0.5;
      s.min[this.normal] = c[this.normal] - d * 0.5;
      s.max[this.normal] = c[this.normal] + d * 0.5;
    }
  }
  reset() {
    this.clearTime = this.progress = this.target = 0;
    this.pose();
  }
}
