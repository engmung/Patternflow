"use client";

import { useState } from "react";
import shell from "../build/BuildGuide.module.css";
import Icon from "../build/BuildIcon";
import type { GuideLang } from "../store";
import { LAB_WINDOW_WORDS } from "../LabWindow";
import css from "./LabGuide.module.css";

const words = {
  en: { route: "From code to your board", steps: ["Write a pattern", "Convert it for the board", "Install and check"], done: "Check off each step" },
  ko: { route: "코드에서 내 보드까지", steps: ["패턴 쓰기", "보드용으로 변환하기", "설치하고 확인하기"], done: "한 일에 체크하세요" },
};
const targets = [["JS", "lab-3"], [".h", "lab-6"], ["K4", "lab-7"]];

export function LabPath({ lang }: { lang: GuideLang }) {
  const text = words[lang];
  return (
    <>
      <div className={shell.group}>{text.route}</div>
      <nav className={`${shell.outline} ${css.route}`} aria-label={text.route}>
        {targets.map(([badge, id], i) => (
          <a key={id} href={`#${id}`}><code>{badge}</code>{text.steps[i]}<Icon name="go" size={16} /></a>
        ))}
      </nav>
    </>
  );
}

export function LabLink({ lang }: { lang: GuideLang }) {
  return (
    <div className={shell.links}>
      <a href="/pattern-lab" target="_blank" rel="noopener">{LAB_WINDOW_WORDS[lang].phoneOpen} ↗</a>
    </div>
  );
}

// These checks are a reader's scratch list. They never click a Lab button,
// ask for the clipboard, or communicate with the board.
export function LabTransfer({ lang, instructions }: { lang: GuideLang; instructions: string[] }) {
  const [checked, setChecked] = useState<boolean[]>([]);
  const count = checked.filter(Boolean).length;
  return (
    <fieldset className={css.list}>
      <legend>
        {words[lang].done}
        <span role="status">{count} / {instructions.length}</span>
      </legend>
      {instructions.map((line, i) => (
        <label key={i}>
          <input type="checkbox" checked={checked[i] ?? false} onChange={() => {
            setChecked((prev) => {
              const next = [...prev];
              next[i] = !next[i];
              return next;
            });
          }} />
          <span>{line}</span>
        </label>
      ))}
    </fieldset>
  );
}
