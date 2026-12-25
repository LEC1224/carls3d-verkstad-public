import type { ColorOption } from "../lib/colors";

export default function ColorSwatch({ color, size = 20 }: {
  color: Pick<ColorOption, "hex" | "finish">;
  size?: number;
}) {
  const { hex, finish = "plain" } = color;
  return (
    <span aria-hidden="true" data-finish={finish}
      className="relative inline-block shrink-0 overflow-hidden rounded-full ring-1 ring-inset ring-black/20"
      style={{ width: size, height: size, backgroundColor: hex }}>
      {finish === "silk" && (
        <svg viewBox="0 0 32 32" className="h-full w-full" style={{ background: "linear-gradient(135deg,#0003,transparent 50%,#0006)" }}>
          <path fill="#fff" fillOpacity=".95" stroke="#0002" strokeWidth=".6" d="M5 18C3 9 10 2 20 5C13 6 8 10 5 18Z" />
          <path fill="#fff" fillOpacity=".55" d="M13 28Q24 29 28 16Q28 30 13 28" />
        </svg>
      )}
      {finish === "glitter" && (
        <svg viewBox="0 0 32 32" className="h-full w-full" fill="white" style={{ background: "linear-gradient(145deg,#fff2,#0003)" }}>
          <path stroke="#0004" strokeWidth=".7" d="M11 4Q12 11 18 12Q12 13 11 20Q10 13 4 12Q10 11 11 4M22 13Q23 19 29 20Q23 21 22 27Q21 21 15 20Q21 19 22 13" />
          <circle cx="22" cy="7" r="1.8" /><circle cx="9" cy="23" r="1.6" />
          <circle cx="16" cy="27" r="1" /><circle cx="27" cy="13" r="1" /><circle cx="4" cy="18" r="1" />
        </svg>
      )}
      {finish === "matte" && (
        <span className="absolute inset-0" style={{
          backgroundColor: "#8882",
          backgroundImage: "radial-gradient(circle at 1.5px 1.5px, #0005 .55px, transparent .95px), radial-gradient(circle at 3.5px 3.5px, #fff8 .55px, transparent .95px)",
          backgroundSize: "4px 4px",
        }} />
      )}
    </span>
  );
}
