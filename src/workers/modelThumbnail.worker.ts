import { openMesh } from "../lib/meshReader";
import { rasterizeThumbnail } from "../lib/thumbnailRaster";

// Webpack bundles this entry independently of the checkout and the interactive viewer.
const worker = self as unknown as { onmessage: (event: MessageEvent<File>) => void; postMessage: (data: Uint8Array | null, transfer?: Transferable[]) => void };
worker.onmessage = async ({ data: file }) => {
  try {
    const mesh = openMesh(file.name, new Uint8Array(await file.arrayBuffer()));
    const light = rasterizeThumbnail(mesh);
    worker.postMessage(light, [light.buffer]);
  } catch {
    worker.postMessage(null);
  }
};
