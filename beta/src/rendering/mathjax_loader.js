/** Literal imports so the viewer bundle includes MathJax. TypeScript does not compile this file. */

function exportOf(mod, name) {
  if (mod && mod[name] !== undefined) return mod[name];
  if (mod && mod.default && mod.default[name] !== undefined) return mod.default[name];
  return undefined;
}

export async function createConverter() {
  const [mathjaxMod, texMod, svgMod, adaptorMod, handlerMod] = await Promise.all([
    import("mathjax-full/js/mathjax.js"),
    import("mathjax-full/js/input/tex.js"),
    import("mathjax-full/js/output/svg.js"),
    import("mathjax-full/js/adaptors/liteAdaptor.js"),
    import("mathjax-full/js/handlers/html.js"),
  ]);
  await Promise.all([
    import("mathjax-full/js/input/tex/base/BaseConfiguration.js"),
    import("mathjax-full/js/input/tex/ams/AmsConfiguration.js"),
  ]);
  const mathjax = exportOf(mathjaxMod, "mathjax");
  const TeX = exportOf(texMod, "TeX");
  const SVG = exportOf(svgMod, "SVG");
  const liteAdaptor = exportOf(adaptorMod, "liteAdaptor");
  const register = exportOf(handlerMod, "RegisterHTMLHandler");
  const adaptor = liteAdaptor();
  register(adaptor);
  const html = mathjax.document("", {
    InputJax: new TeX({ packages: ["base", "ams"] }),
    OutputJax: new SVG({ fontCache: "none" }),
  });
  return (latex, display) => adaptor.outerHTML(html.convert(latex, { display }));
}
