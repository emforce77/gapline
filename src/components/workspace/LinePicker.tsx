"use client";

import { useId, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import type { Cue } from "@/lib/pipeline/schemas";
import { CuePicker } from "./Timeline";

/**
 * Arrow keys move through the closed list without opening each line (Chromium fires a change per
 * arrow press). Its hint is a hidden copy: the visible one leaves the page while a line is open.
 */
export function LinePicker({
  cues,
  lineNumbers,
  language,
  openCueId,
  disabled,
  onOpen,
}: {
  cues: Cue[];
  lineNumbers: Map<string, number>;
  language: string;
  openCueId: string | null;
  disabled: boolean;
  onOpen: (cueId: string) => void;
}) {
  const { t } = useI18n();
  const hint = useId();
  // The line the list shows while the viewer arrows through it, before they open one.
  const [arrowedTo, setArrowedTo] = useState<string | null>(null);
  // Set by a key press in the list, so the change it causes only moves the list.
  const keys = useRef(false);
  const open = (id: string) => {
    setArrowedTo(null);
    onOpen(id);
  };
  return (
    <div
      style={{ display: "contents" }}
      onKeyDownCapture={(event) => {
        if (event.key === "Enter") {
          const value = (event.target as HTMLSelectElement).value;
          if (!value) return;
          event.preventDefault();
          open(value);
          return;
        }
        keys.current = event.key !== "Tab";
      }}
      onKeyUpCapture={() => {
        keys.current = false;
      }}
      onBlurCapture={() => setArrowedTo(null)}
    >
      <CuePicker
        cues={cues}
        lineNumbers={lineNumbers}
        language={language}
        selectedCueId={arrowedTo ?? openCueId}
        disabled={disabled}
        describedBy={hint}
        onSelect={(id) => (keys.current ? setArrowedTo(id) : open(id))}
      />
      <p id={hint} hidden>
        {t.line.pickHint} {t.line.pickHintKeys}
      </p>
    </div>
  );
}
