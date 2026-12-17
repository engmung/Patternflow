"use client";

import { useLayoutEffect, useRef } from "react";
import { getSim, useGuideStore, type GuideLang } from "../store";
import { bindControls, detent, lastDetent } from "./playPad";
import css from "./OriginControls.module.css";

const words = {
  ko: { offline: "3D를 열지 못했어요. 기기에서 오른쪽 위 K1을 돌리면 Origin의 색이 바뀌어요.", tryIt: "밀어서 노브를 돌려 보세요", knobs: ["색", "속도", "타일 배치", "촘촘함"] },
  en: { offline: "The 3D model couldn’t load. On your board, turn K1 at the top right to change the colour of Origin.", tryIt: "Slide to turn a knob", knobs: ["Colour", "Speed", "Tiling", "Frequency"] },
};

// Physical order on the front panel, counting knob indices from zero.
const order = [1, 0, 3, 2];

export default function OriginControls({ lang, panel }: { lang: GuideLang; panel: "opening" | "knobs" }) {
  const pad = useRef<HTMLFieldSetElement>(null);
  const last = useRef<number[]>([]);
  const text = words[lang];

  useLayoutEffect(() => {
    const el = pad.current!;
    const inputs = Array.from(el.querySelectorAll("input"));
    let prev: readonly number[] | null = null;
    let enabled = false;
    let active: number | null = null;
    return bindControls(panel, (sim, snap) => {
      const values = sim.given()?.input.knobValues;
      const live = snap.mode === "run" && snap.pack === "origin" && !!values;
      if (enabled !== live) {
        enabled = live;
        el.disabled = !live;
      }
      if (!live || !values) {
        prev = null;
        return;
      }
      for (let i = 0; i < order.length; i++) {
        const k = order[i];
        const input = inputs[i];
        if (active !== snap.activeKnob) input.parentElement!.toggleAttribute("data-turning", k === snap.activeKnob);
        // A quick tap can start and end between frames. The pattern's
        // input still shows the reset even when no press is visible.
        if (prev?.[k] === values[k]) continue;
        const reading = sim.knobReadout(k);
        const value = detent(k, reading);
        last.current[k] = value;
        input.value = String(value);
        input.style.setProperty("--at", (100 * value) / lastDetent(k) + "%");
        input.setAttribute("aria-valuetext", reading.value.toFixed(2));
      }
      prev = values;
      active = snap.activeKnob;
    });
  }, [panel]);

  function takeOver() {
    const state = useGuideStore.getState();
    if (state.handsOn) return;
    getSim().releaseAll();
    state.setHandsOn(true);
  }

  return (
    <>
      <p className={css.offline} data-model-offline="">{text.offline}</p>
      <fieldset ref={pad} className={css.pad} data-play-pad={panel} disabled>
        <legend><b>Origin</b> {text.tryIt}</legend>
        <div>
          {order.map((k) => (
            <label key={k}>
              <span>K{k + 1}</span> {text.knobs[k]}
              <input
                data-knob={k + 1}
                type="range"
                min={0}
                max={lastDetent(k)}
                defaultValue={0}
                onPointerDown={takeOver}
                onInput={(e) => {
                  takeOver();
                  const input = e.currentTarget;
                  const position = input.valueAsNumber;
                  const delta = position - last.current[k];
                  if (delta) getSim().turn(k, delta);
                  last.current[k] = position;
                  input.style.setProperty("--at", (100 * position) / lastDetent(k) + "%");
                }}
              />
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
