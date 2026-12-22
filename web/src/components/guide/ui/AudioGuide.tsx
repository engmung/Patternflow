import shell from "../build/BuildGuide.module.css";
import Icon from "../build/BuildIcon";
import { AUDIO_COPY } from "../copy/audio";
import type { GuideLang } from "../store";
import css from "./AudioGuide.module.css";

const words = {
  en: { demo: "Try mapping", choose: "What do you want to connect?", channel: "Channel 1", out: "CC to DAW", into: "CC to board", notes: "Notes ↔" },
  ko: { demo: "매핑 연습하기", choose: "무엇을 연결할까요?", channel: "채널 1", out: "CC → DAW", into: "CC → 보드", notes: "노트 ↔" },
};

export function MappingLink({ lang }: { lang: GuideLang }) {
  return (
    <a className={css.try} href="#browser-4">
      <svg width="16" height="18" viewBox="0 0 16 18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M2 6v6M6 1v16M10 4v10M14 7v4" />
      </svg>
      {words[lang].demo}
    </a>
  );
}

export function AudioRoutes({ lang }: { lang: GuideLang }) {
  const labels = AUDIO_COPY[lang].opening.chapters;
  const title = words[lang].choose;
  return (
    <>
      <div className={shell.group}>{title}</div>
      <nav className={`${shell.outline} ${css.routes}`} aria-label={title}>
        {["browser", "mic", "midi"].map((scene, i) => (
          <a key={scene} href={`#${scene}`}>{labels[i + 1]}<Icon name="go" size={16} /></a>
        ))}
      </nav>
    </>
  );
}

// The chapter covers hand turns out and absolute knob values in (docs/midi-spec.md).
// Keep the buttons in the same columns as their knobs.
export function MidiMap({ lang }: { lang: GuideLang }) {
  const labels = words[lang];
  const rows = [
    [labels.out, 24, 25, 26, 27],
    [labels.into, 20, 21, 22, 23],
    [labels.notes, 60, 61, 62, 63],
  ];
  return (
    <table className={css.map} aria-label={labels.channel}>
      <thead>
        <tr>
          <th scope="col">{labels.channel}</th>
          {["K1", "K2", "K3", "K4"].map((knob) => <th key={knob} scope="col">{knob}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, ...numbers]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            {numbers.map((n) => <td key={n}>{n}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Match the short status printed by the popup or the Microphone switch,
// including when a Korean particle immediately follows the chip.
export function AudioStatus({ text }: { text: string }) {
  const match = /Aud off|Live|Error|not detected|not answering|listening/.exec(text);
  if (!match) return text;
  return (
    <>
      {text.slice(0, match.index)}
      <code className={css.status} lang="en">{match[0]}</code>
      {text.slice(match.index + match[0].length)}
    </>
  );
}
