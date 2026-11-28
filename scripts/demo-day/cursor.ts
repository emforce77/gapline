/**
 * A drawn pointer for the recording. Playwright's input goes to the page through Chrome, not
 * through the X server, so x11grab sees no pointer; this one is drawn in the page, follows the
 * moves the recorder makes, and pulses on each click. It hides nothing of the app.
 */
import type { BrowserContext, Locator, Page } from "playwright-core";

const MOVE_MS = 520;

const INSTALL = `
(() => {
  const install = () => {
    if (document.getElementById("demo-day-cursor")) return;
    const el = document.createElement("div");
    el.id = "demo-day-cursor";
    el.innerHTML = '<svg width="26" height="26" viewBox="0 0 28 28"><path d="M4 2 L4 22 L9.5 17 L13 25 L16.5 23.5 L13 15.5 L20.5 15.5 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg><span></span>';
    const x = Number(sessionStorage.getItem("demoCursorX") || 900);
    const y = Number(sessionStorage.getItem("demoCursorY") || 420);
    Object.assign(el.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none",
      transform: "translate(" + x + "px, " + y + "px)", transition: "transform ${MOVE_MS}ms cubic-bezier(.3,.7,.2,1)" });
    const ring = el.querySelector("span");
    Object.assign(ring.style, { position: "absolute", left: "-14px", top: "-14px", width: "32px", height: "32px",
      borderRadius: "50%", border: "2px solid #f2b84b", opacity: "0" });
    document.documentElement.appendChild(el);
    window.__demoDayCursor = {
      move(nx, ny) {
        sessionStorage.setItem("demoCursorX", String(nx));
        sessionStorage.setItem("demoCursorY", String(ny));
        el.style.transform = "translate(" + nx + "px, " + ny + "px)";
      },
      pulse() {
        ring.style.transition = "none"; ring.style.transform = "scale(0.4)"; ring.style.opacity = "1";
        requestAnimationFrame(() => { ring.style.transition = "transform 380ms ease, opacity 380ms ease";
          ring.style.transform = "scale(1.5)"; ring.style.opacity = "0"; });
      },
    };
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install);
  else install();
})();
`;

type CursorWindow = { __demoDayCursor?: { move(x: number, y: number): void; pulse(): void } };

export async function installCursor(context: BrowserContext): Promise<void> {
  await context.addInitScript(INSTALL);
}

/** Glides the pointer to (x, y) in CSS pixels and waits for the move to finish. */
export async function moveTo(page: Page, x: number, y: number): Promise<void> {
  await page.evaluate(
    ([nx, ny]) => (window as unknown as CursorWindow).__demoDayCursor?.move(nx, ny),
    [x, y],
  );
  await page.mouse.move(x, y);
  await page.waitForTimeout(MOVE_MS + 60);
}

/** Brings `target` into view (centred, smoothly) and returns its centre. */
export async function bringIntoView(target: Locator): Promise<{ x: number; y: number }> {
  await target.waitFor({ state: "visible" });
  const inView = await target.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight;
  });
  if (!inView) {
    await target.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
    await target.page().waitForTimeout(700);
  }
  const box = await target.boundingBox();
  if (!box) throw new Error("Target has no box");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Points at `target` without clicking (`across` is where along its width, 0–1). */
export async function pointAt(target: Locator, across = 0.5): Promise<void> {
  await bringIntoView(target);
  const box = (await target.boundingBox())!;
  await moveTo(target.page(), box.x + box.width * across, box.y + box.height / 2);
}

/** Glides to `target`, pulses and clicks it like a person would. */
export async function clickOn(target: Locator, across = 0.5): Promise<void> {
  await pointAt(target, across);
  const page = target.page();
  await page.evaluate(() => (window as unknown as CursorWindow).__demoDayCursor?.pulse());
  const box = (await target.boundingBox())!;
  await page.mouse.click(box.x + box.width * across, box.y + box.height / 2);
}
