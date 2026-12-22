import { fireEvent, render, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useStepKeys } from "./useStepKeys";

afterEach(() => history.replaceState(null, "", "/"));

it("follows the step links unless the map or another control has the keys", () => {
  const { container } = render(<><dialog open /><input /></>);
  const escape = vi.fn();
  renderHook(() => useStepKeys({ prev: "flash", next: "flash-2", escape }));
  fireEvent.keyDown(window, { key: "ArrowRight" });
  fireEvent.keyDown(window, { key: "Escape" });
  container.querySelector("dialog")!.removeAttribute("open");
  fireEvent.keyDown(container.querySelector("input")!, { key: "k" });
  fireEvent.keyDown(window, { key: "ArrowLeft", altKey: true });
  expect(location.hash).toBe("");
  expect(escape).not.toHaveBeenCalled();
  fireEvent.keyDown(window, { key: "j" });
  expect(location.hash).toBe("#flash-2");
  fireEvent.keyDown(window, { key: "ArrowLeft" });
  expect(location.hash).toBe("#flash");
  fireEvent.keyDown(window, { key: "Escape" });
  expect(escape).toHaveBeenCalledOnce();
});

it("moves past a dialog that is not on screen, and stops at either end", () => {
  render(<div hidden><section role="dialog" /></div>);
  const first: { prev?: string; next?: string } = { next: "flash" };
  const { rerender } = renderHook((at) => useStepKeys({ ...at, escape: vi.fn() }), { initialProps: first });
  fireEvent.keyDown(window, { key: "ArrowLeft" });
  expect(location.hash).toBe("");
  fireEvent.keyDown(window, { key: "ArrowRight" });
  expect(location.hash).toBe("#flash");
  rerender({ prev: "top" });
  fireEvent.keyDown(window, { key: "ArrowRight" });
  expect(location.hash).toBe("#flash");
});
