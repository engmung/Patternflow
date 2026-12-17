import { fireEvent, render } from "@testing-library/react";
import { expect, it } from "vitest";
import { LAB_COPY } from "../copy/lab";
import { PAGES } from "../pages";
import { LabLink, LabPath, LabTransfer } from "./LabGuide";
import { readingOrder } from "./reading";

it.each(["ko", "en"] as const)("keeps the %s Lab route in order and the transfer checks local", (lang) => {
  const { getAllByRole, getByRole } = render(
    <>
      <LabPath lang={lang} />
      <LabLink lang={lang} />
      <LabTransfer lang={lang} instructions={LAB_COPY[lang].steps[6].body} />
    </>,
  );
  const anchors = readingOrder(PAGES.make.text(lang)).map((s) => "#" + s.anchor);
  const links = getAllByRole("link").map((a) => a.getAttribute("href"));
  expect(links).toEqual(["#lab-3", "#lab-6", "#lab-7", "/pattern-lab"]);
  for (const link of links.slice(0, 3)) expect(anchors).toContain(link);
  const checks = getAllByRole("checkbox");
  expect(checks).toHaveLength(4);
  for (const key of ["#pragma once", "Apply to my Patternflow", "Send over Wi-Fi", "K4"]) {
    fireEvent.click(getByRole("checkbox", { name: new RegExp(key) }));
  }
  expect(getByRole("status")).toHaveTextContent("4 / 4");
  fireEvent.click(checks[1]);
  expect(getByRole("status")).toHaveTextContent("3 / 4");
});
