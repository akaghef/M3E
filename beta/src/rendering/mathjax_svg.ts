let converting: Promise<(latex: string, display: boolean) => string> | null = null;

/** Load MathJax SVG output once, on the first formula. The package version is pinned. */
export function convertLatexToSvg(latex: string, display: boolean): Promise<string> {
  converting ||= loadMathJax();
  return converting.then((convert) => convert(latex, display));
}

function loadMathJax(): Promise<(latex: string, display: boolean) => string> {
  return import("./mathjax_loader.js").then((mod) => mod.createConverter());
}
