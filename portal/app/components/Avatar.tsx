const COLOURS = ["#b35500", "#3d6b4f", "#2c5d8a", "#7a3e8a", "#8a5a1e", "#a32020", "#2e6e6e", "#5b5b8a"];

/** Up to two initials from a name ("Zara Qureshi" → "ZQ"). */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = (words.length > 1 ? [words[0], words[words.length - 1]] : words).map((w) => [...w][0] ?? "");
  return letters.join("").toUpperCase() || "?";
}

function colourFor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return COLOURS[h % COLOURS.length];
}

/** A coloured circle with someone's initials, so conversations are easier to follow. */
export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  return (
    <span className={`avatar avatar-${size}`} style={{ background: colourFor(name) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
