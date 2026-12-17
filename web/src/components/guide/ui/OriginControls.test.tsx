import { fireEvent, render } from "@testing-library/react";
import { expect, it } from "vitest";
import { getSim, useGuideStore } from "../store";
import OriginControls from "./OriginControls";
import { detent, playMenuOpen, syncPlayPad } from "./playPad";

it.each(["en", "ko"] as const)("connects the %s sliders to the same four knobs as the model", (lang) => {
  const sim = getSim();
  const frame = () => {
    sim.tick(0.016);
    syncPlayPad(sim, sim.snapshot(), "opening", 0);
  };
  sim.setPack("origin");
  sim.setMode("run");
  useGuideStore.setState({ page: "play", scene: "opening", handsOn: false });
  const { getAllByRole } = render(<OriginControls panel="opening" lang={lang} />);
  frame();
  const inputs = getAllByRole("slider") as HTMLInputElement[];
  expect(inputs.map((el) => el.dataset.knob)).toEqual(["2", "1", "4", "3"]);
  for (const input of inputs) {
    const k = Number(input.dataset.knob) - 1;
    expect(input).toHaveAccessibleName(new RegExp("K" + (k + 1)));
    expect(input).toBeEnabled();
    const first = Number(input.value);
    const target = first > 10 ? first - 6 : first + 6;
    fireEvent.input(input, { target: { value: String(target) } });
    frame();
    expect(detent(k, sim.knobReadout(k))).toBe(target);
    expect(useGuideStore.getState().handsOn).toBe(true);
    sim.turn(k, 2);
    frame();
    expect(Number(input.value)).toBe(target + 2);
    sim.press(k);
    sim.release(k);
    frame();
    expect(input.value).toBe("0");
  }
  sim.setMode("brightness");
  frame();
  expect(playMenuOpen()).toBe(true);
  expect(inputs[0]).toBeDisabled();
  sim.setMode("run");
  frame();
  expect(playMenuOpen()).toBe(false);
  expect(inputs[0]).toBeEnabled();
});
