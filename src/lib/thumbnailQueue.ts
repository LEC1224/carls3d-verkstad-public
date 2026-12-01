type Listener = (light: Uint8Array | null) => void;
const cache = new WeakMap<File, Uint8Array | null>();
const queue = new Map<File, Set<Listener>>();
let active: { file: File; worker: Worker } | undefined;

function renderNext() {
  if (active || !queue.size) return;
  const [file, listeners] = queue.entries().next().value as [File, Set<Listener>];
  function finish(light: Uint8Array | null) {
    if (queue.get(file) !== listeners) return;
    active?.worker.terminate();
    active = undefined;
    queue.delete(file);
    cache.set(file, light);
    listeners.forEach(listener => listener(light));
    renderNext();
  }
  try {
    const worker = new Worker(new URL("../workers/modelThumbnail.worker.ts", import.meta.url));
    active = { file, worker };
    worker.onmessage = ({ data }: MessageEvent<Uint8Array | null>) => finish(data);
    worker.onerror = event => { event.preventDefault(); finish(null); };
    worker.onmessageerror = () => finish(null);
    worker.postMessage(file);
  } catch {
    finish(null);
  }
}

// Duplicated cart items share the lighting map. Keep at most one model in a worker at a time.
export function subscribeThumbnail(file: File, listener: Listener): () => void {
  if (cache.has(file)) {
    listener(cache.get(file)!);
    return () => {};
  }
  const listeners = queue.get(file) ?? new Set<Listener>();
  listeners.add(listener);
  queue.set(file, listeners);
  renderNext();
  return () => {
    listeners.delete(listener);
    if (listeners.size || queue.get(file) !== listeners) return;
    queue.delete(file);
    if (active?.file === file) {
      active.worker.terminate();
      active = undefined;
      renderNext();
    }
  };
}
