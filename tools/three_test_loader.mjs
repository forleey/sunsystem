// Match index.html exactly, including the browser's meshopt decoder.
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'three' || specifier.startsWith('three/addons/')) {
    const relative = specifier === 'three' ? 'three.module.min.js' : specifier.slice('three/addons/'.length);
    return { url: new URL('../vendor/three/' + relative, import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
