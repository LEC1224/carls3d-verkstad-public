import { useEffect, useRef, useState } from "react";
import { FileIcon } from "@radix-ui/react-icons";

type Props = { file: File; color: string };

export default function ModelThumbnail({ file, color }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [light, setLight] = useState<Uint8Array | null>();
  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;
    setLight(undefined);
    if (typeof Worker === "undefined") { setLight(null); return; }
    import("../lib/thumbnailQueue").then(({ subscribeThumbnail }) => {
      if (mounted) unsubscribe = subscribeThumbnail(file, setLight);
    }).catch(() => { if (mounted) setLight(null); });
    return () => { mounted = false; unsubscribe?.(); };
  }, [file]);

  useEffect(() => {
    if (!light || !canvas.current) return;
    const ctx = canvas.current.getContext("2d");
    if (!ctx) { setLight(null); return; }
    const size = Math.sqrt(light.length);
    const image = ctx.createImageData(size, size);
    const hex = parseInt(color.slice(1), 16);
    const r = hex >> 16, g = (hex >> 8) & 255, b = hex & 255;
    for (let i = 0; i < light.length; i++) {
      if (!light[i]) continue;
      const exposure = (light[i] - 1) / 254;
      const diffuse = 0.55 + 0.44 * exposure;
      const reflection = 5 + 29 * exposure * exposure;
      image.data[i * 4] = r * diffuse + reflection;
      image.data[i * 4 + 1] = g * diffuse + reflection;
      image.data[i * 4 + 2] = b * diffuse + reflection;
      image.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, [light, color]);

  if (light) {
    const size = Math.sqrt(light.length);
    return <canvas ref={canvas} width={size} height={size} aria-hidden="true" className="h-full w-full" />;
  }
  return <span aria-hidden="true" className="flex flex-col items-center gap-1 text-slate-400">
    <FileIcon width={21} height={21} />
    {light === null && <span className="text-[9px] font-semibold uppercase">{file.name.split(".").pop()}</span>}
  </span>;
}
