const TOKENS: Record<string, [number, number, number]> = {
  void: [8, 9, 10],
  bone: [237, 231, 218],
  ash: [140, 135, 121],
  seal: [199, 160, 58],
  crimson: [179, 43, 43],
  buttonInk: [11, 11, 12],
};

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(hex: [number, number, number]): number {
  const [r = 0, g = 0, b = 0] = hex.map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: [number, number, number], b: [number, number, number]): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS: [string, string, string][] = [
  ["bone", "void", "body text (UI-UX claims ~14.8:1)"],
  ["ash", "void", "secondary text (UI-UX claims ~5.3:1)"],
  ["seal", "void", "seal-colored labels and links"],
  ["buttonInk", "seal", "primary button text on seal background"],
  ["crimson", "void", "outcome/dissent accents (large text only)"],
];

for (const [fg, bg, use] of PAIRS) {
  const value = ratio(TOKENS[fg] ?? [0, 0, 0], TOKENS[bg] ?? [0, 0, 0]);
  const aa = value >= 4.5 ? "AA" : value >= 3 ? "AA-large" : "FAIL";
  console.log(
    `${fg} on ${bg}: ${value.toFixed(2)}:1  [${aa}]  — ${use}`,
  );
}
