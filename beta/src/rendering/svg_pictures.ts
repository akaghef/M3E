import { onImageChange, pictureAt } from "./image_bitmaps";

/**
 * Puts the pictures into the markup of `paintSvg`. It looks only at what is in the document. The SVG scene
 * keeps the nodes off the screen out of it, so nothing is asked for them.
 */
export class SvgPictures {
  private readonly shown: HTMLCollectionOf<Element>;

  /** `scale` tells the device pixels for each unit of the scene. */
  constructor(root: SVGSVGElement, private readonly scale: () => number) {
    this.shown = root.getElementsByClassName("painted-picture");
    onImageChange((imageKey) => this.refresh(imageKey));
  }

  /** Every picture on the screen, or only those that this key can belong to. */
  refresh(changed?: string): void {
    if (!this.shown.length) return;
    const scale = this.scale();
    for (const picture of this.shown) {
      const imageKey = picture.getAttribute("data-picture")!, fullKey = picture.getAttribute("data-full") ?? undefined;
      if (changed && changed !== imageKey && changed !== fullKey) continue;
      const image = picture.lastElementChild!;
      const now = pictureAt({
        imageKey, fullKey, fit: image.getAttribute("preserveAspectRatio")!.endsWith("slice") ? "cover" : "contain",
        imageW: Number(image.getAttribute("width")), imageH: Number(image.getAttribute("height")),
      }, scale);
      if (now.picture?.state === "ready") {
        if (image.getAttribute("href") !== now.key) image.setAttribute("href", now.key);
      } else if (image.hasAttribute("href")) continue; // What is shown stays until something can take its place.
      picture.setAttribute("data-state", now.picture?.state ?? "loading");
    }
  }
}

/** When a node is drawn again, the picture that stands on the screen moves into the new markup. */
export function keepPicture(from: Element, to: Element): void {
  if (!to.classList.contains("painted-picture") || to.getAttribute("data-picture") !== from.getAttribute("data-picture")) return;
  to.setAttribute("data-state", from.getAttribute("data-state")!);
  const href = from.lastElementChild!.getAttribute("href");
  if (href) to.lastElementChild!.setAttribute("href", href);
}
