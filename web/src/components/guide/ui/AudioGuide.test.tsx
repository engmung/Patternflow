import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { AUDIO_COPY } from "../copy/audio";
import { PAGES } from "../pages";
import { AudioRoutes, AudioStatus, MappingLink, MidiMap } from "./AudioGuide";
import { readingOrder } from "./reading";

it.each(["ko", "en"] as const)("links the %s edition check to each source and the working editor", (lang) => {
  const { getAllByRole } = render(<><AudioRoutes lang={lang} /><MappingLink lang={lang} /></>);
  const links = getAllByRole("link").map((a) => a.getAttribute("href"));
  expect(links).toEqual(["#browser", "#mic", "#midi", "#browser-4"]);
  const anchors = readingOrder(PAGES.audio.text(lang)).map((s) => "#" + s.anchor);
  for (const link of links) expect(anchors).toContain(link);
  expect(AUDIO_COPY[lang].browser.steps[3].extra).toBe("editorLive");
});

it.each(["ko", "en"] as const)("lines up each %s knob with its messages in both directions", (lang) => {
  const { getAllByRole } = render(<MidiMap lang={lang} />);
  const headers = getAllByRole("columnheader").map((h) => h.textContent);
  expect(headers.slice(1)).toEqual(["K1", "K2", "K3", "K4"]);
  expect(getAllByRole("rowheader")[0]).toHaveTextContent("DAW");
  expect(getAllByRole("cell").map((td) => Number(td.textContent))).toEqual([
    24, 25, 26, 27,
    20, 21, 22, 23,
    60, 61, 62, 63,
  ]);
});

it.each(["ko", "en"] as const)("preserves every word next to the %s status chips", (lang) => {
  const { browser, mic } = AUDIO_COPY[lang];
  const lines = [...browser.steps[2].body, ...mic.steps[6].body];
  const { container } = render(lines.map((text) => <p key={text}><AudioStatus text={text} /></p>));
  expect(container.textContent).toBe(lines.join(""));
  expect(Array.from(container.querySelectorAll("code"), (c) => c.textContent)).toEqual([
    "Aud off", "Live", "Error", "not detected", "not answering", "listening",
  ]);
});
