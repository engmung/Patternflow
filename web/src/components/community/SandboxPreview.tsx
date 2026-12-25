"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  logicalKnobUnitsPerTurn,
  LOGICAL_KNOB_WRAP,
} from "@/lib/pattern/controls";
import { PATTERN_SANDBOX_URL } from "@/lib/community/sandboxUrl";
import { STILL } from "@/lib/community/thumbs";

// Live pattern preview for community (i.e. untrusted) code.
//
// The sandbox gets its pattern when it says pf-ready. A document that booted
// before this component could listen (the page came from the server with the
// iframe already in it) said so to nobody, so the pattern is also sent once on
// mount; a document still loading never sees that one. Until 25 December 2026
// it went out on mount, at 50, 150 and 200 ms, on pf-ready and on load, and
// each one that landed compiled the pattern again and started it over.

type Props = {
  code: string;
  knobValues: number[];
  knobRanges: Array<[number, number]>;
  running?: boolean;
  /** A still of this pattern is on screen underneath. The preview keeps out of
   *  sight until it first runs, and then moves on from the still's own frame. */
  overStill?: boolean;
  className?: string;
  style?: React.CSSProperties;
  /** Called with (ok, error) after each load and on runtime errors. */
  onStatus?: (ok: boolean, error?: string) => void;
};

export default function SandboxPreview({
  code,
  knobValues,
  knobRanges,
  running = true,
  overStill = false,
  className,
  style,
  onStatus,
}: Props) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [isShown, setIsShown] = useState(false);

  // Latest props for callbacks that fire outside the render cycle
  const stateRef = useRef({ code, knobValues, knobRanges, running, overStill, onStatus });
  useEffect(() => {
    stateRef.current = { code, knobValues, knobRanges, running, overStill, onStatus };
  });

  // The code the sandbox was last sent, so only a changed one goes again.
  const sentCodeRef = useRef(code);
  const sendLoad = useCallback(() => {
    const target = frameRef.current?.contentWindow;
    if (!target) return;
    const state = stateRef.current;
    sentCodeRef.current = state.code;
    if (state.overStill) setIsShown(false);
    target.postMessage(
      {
        type: "pf-load",
        code: state.code,
        knobValues: state.knobValues,
        knobRanges: state.knobRanges,
        knobWrap: [...LOGICAL_KNOB_WRAP],
        knobUnitsPerTurn: logicalKnobUnitsPerTurn(state.knobRanges),
        running: state.running,
        still: state.overStill ? STILL : null,
      },
      "*",
    );
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      const msg = event.data as { type?: string; ok?: boolean; error?: string };
      if (msg?.type === "pf-ready") {
        sendLoad();
      } else if (msg?.type === "pf-status") {
        // Loaded is not yet drawn: over a still, pf-live is the first frame.
        if (msg.ok && !stateRef.current.overStill) setIsShown(true);
        stateRef.current.onStatus?.(Boolean(msg.ok), msg.error);
      } else if (msg?.type === "pf-live") {
        setIsShown(true);
      }
    };

    window.addEventListener("message", handleMessage);
    sendLoad();
    return () => window.removeEventListener("message", handleMessage);
  }, [sendLoad]);

  // Changed code goes over after a pause: the pattern page's editor changes it
  // on every keystroke.
  useEffect(() => {
    if (code === sentCodeRef.current) return;
    const timeout = window.setTimeout(sendLoad, 150);
    return () => window.clearTimeout(timeout);
  }, [code, sendLoad]);

  // Knob turns go straight through
  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage(
      { type: "pf-knobs", values: knobValues, ranges: knobRanges },
      "*",
    );
  }, [knobValues, knobRanges]);

  // Toggle running state
  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage({ type: "pf-run", running }, "*");
  }, [running]);

  return (
    <iframe
      ref={frameRef}
      src={PATTERN_SANDBOX_URL}
      sandbox="allow-scripts"
      className={className}
      style={{
        opacity: isShown ? 1 : 0,
        transition: "opacity 100ms ease-out",
        ...style,
      }}
      title="Pattern preview (sandboxed)"
    />
  );
}
