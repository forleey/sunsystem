// Opt-in. Report observed frame delivery separately from completed WebGL work.
// A synchronous readback includes the GPU cost and the stall, but no vsync.
import { frameBufferInfo, frameStats, withComposerStats, rideRaf } from './perf_probe.js?v=116';

export async function measureFlight({ stage, tick, rig, shipView, fleet, requestedDpr }) {
  const { renderer } = stage;
  const gl = renderer.getContext(),
    pixel = new Uint8Array(4);
  const complete = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  const objects = fleet.objects.filter((o) => o.grp.ready);
  await Promise.all([shipView.ready, rig.ready, fleet.bay.ready, ...objects.map((o) => o.grp.ready)]);
  const buffer = frameBufferInfo(renderer, requestedDpr);
  const submitted = [],
    completed = [];
  for (let i = -7; i < 60; i++) {
    const start = performance.now();
    tick(start);
    const sent = performance.now();
    complete();
    if (i >= 0) {
      completed.push(performance.now() - start);
      submitted.push(sent - start);
    }
  }
  const { stats } = withComposerStats(renderer, () => tick(performance.now()));
  const error = gl.getError();
  const result = { buffer, stats, submitted: frameStats(submitted), completed: frameStats(completed), error };
  if (!document.hidden) {
    // Game loop owns rendering during this second measurement.
    const actual = await rideRaf({ seconds: 3.5, onFrame() {} });
    result.presented = actual.stats;
    result.fps = +(1000 / actual.stats.mean).toFixed(1);
  }
  return result;
}
