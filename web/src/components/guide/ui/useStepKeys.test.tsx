import { fireEvent, render, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useStepKeys } from "./useStepKeys";

afterEach(() => {
  history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
});

function desktop(y = 0) {
  const { container } = render(
    <>
      <header />
      <section data-scene="flash">
        <article id="flash-6" data-step="5" style={{ scrollMarginTop: "76px" }}>
          <div><button>Flash</button></div>
        </article>
        <article id="flash-7" data-step="6"><div /></article>
      </section>
    </>,
  );
  const [wifi, power] = container.querySelectorAll("article");
  vi.stubGlobal("innerHeight", 900);
  vi.stubGlobal("scrollY", y);
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("scrollBy", vi.fn());
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(5000);
  vi.spyOn(container.querySelector("header")!, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1440, 68));
  vi.spyOn(wifi, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 1000 - y, 1440, 1246));
  vi.spyOn(power, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 2246 - y, 1440, 900));
  Object.defineProperty(wifi.firstElementChild!, "offsetTop", { value: 108 });
  Object.defineProperty(power.firstElementChild!, "offsetTop", { value: 300 });
  renderHook(() => useStepKeys({ current: container }));
  return container;
}

it("lands the top of a tall Wi-Fi card just below the header", () => {
  desktop();
  fireEvent.keyDown(window, { key: "ArrowRight" });
  expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 1032 }));
});

it("moves straight to the following step when a link landed at the block's scroll margin", () => {
  history.replaceState(null, "", "/guide/play#flash-6");
  desktop(924);
  fireEvent.keyDown(window, { key: "j" });
  expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 2246 }));
});

it("brings a tab stop out from under the header", () => {
  const button = desktop(1070).querySelector("button")!;
  vi.spyOn(button, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 38, 120, 42));
  button.focus();
  expect(window.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ top: -38 }));
});

it("uses the phone's step links unless the map or another control has the keys", () => {
  const { container } = render(<><dialog open /><input /></>);
  renderHook(() => useStepKeys({ current: container }, { prev: "flash", next: "flash-2" }));
  fireEvent.keyDown(window, { key: "ArrowRight" });
  container.querySelector("dialog")!.removeAttribute("open");
  fireEvent.keyDown(container.querySelector("input")!, { key: "k" });
  fireEvent.keyDown(window, { key: "ArrowLeft", altKey: true });
  expect(location.hash).toBe("");
  fireEvent.keyDown(window, { key: "j" });
  expect(location.hash).toBe("#flash-2");
  fireEvent.keyDown(window, { key: "ArrowLeft" });
  expect(location.hash).toBe("#flash");
});

it("keeps the address of a keyboard stop and moves past inactive dialogs", () => {
  const root = desktop();
  const background = document.createElement("div");
  background.hidden = true;
  background.innerHTML = '<section role="dialog"></section>';
  root.append(background);
  const state = { route: "play" };
  history.replaceState(state, "", "/guide/play");
  fireEvent.keyDown(window, { key: "ArrowRight" });
  expect(location.hash).toBe("#flash-6");
  expect(history.state).toEqual(state);
  expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 1032 }));
});
