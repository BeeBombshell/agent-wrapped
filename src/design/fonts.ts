export interface LocalFontAsset {
  family: "Bowlby One" | "JetBrains Mono";
  weight: 400 | 500 | 800;
  style: "normal";
  relativePath: string;
}

export const LOCAL_FONT_ASSETS: readonly LocalFontAsset[] = [
  {
    family: "Bowlby One",
    weight: 400,
    style: "normal",
    relativePath: "src/design/fonts/bowlby-one-latin-400-normal.woff2",
  },
  {
    family: "JetBrains Mono",
    weight: 500,
    style: "normal",
    relativePath: "src/design/fonts/jetbrains-mono-latin-500-normal.woff2",
  },
  {
    family: "JetBrains Mono",
    weight: 800,
    style: "normal",
    relativePath: "src/design/fonts/jetbrains-mono-latin-800-normal.woff2",
  },
] as const;
