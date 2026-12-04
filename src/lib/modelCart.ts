import path from "path";
import { estimateFromFile } from "./estimation";
import type { parseItemsMeta } from "./orderValidation";
import { RequestError } from "./requestErrors";

export function estimateCartEntries(files: { originalFilename?: string | null; filepath: string }[], meta: ReturnType<typeof parseItemsMeta>) {
  return files.map((file, index) => {
    const name = file.originalFilename || path.basename(file.filepath);
    if (!/\.(stl|obj)$/i.test(name)) throw new RequestError(`Endast STL/OBJ: ${name}`);
    const item = meta[index];
    const estimate = estimateFromFile(file.filepath, item.material);
    return {
      index, name, ...item, estimate, dimensionsMm: estimate.dimensionsMm,
      gramsEach: estimate.modelGrams, supportGramsEach: estimate.supportGrams, billableGramsEach: estimate.grams,
    };
  });
}
