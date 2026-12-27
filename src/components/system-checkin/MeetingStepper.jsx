import React from "react";
import { Check } from "lucide-react";

// Progress header for the guided meeting: numbered pills you can tap to jump
// between screens, with a thin progress line underneath.
export default function MeetingStepper({ steps, current, onSelect }) {
  const pct = steps.length > 1 ? Math.round((current / (steps.length - 1)) * 100) : 100;
  return (
    <nav aria-label="Meeting progress" className="mb-5">
      <ol className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {steps.map((s, i) => {
          const active = i === current;
          const past = i < current;
          return (
            <li key={s.id} className="flex-shrink-0">
              <button
                type="button"
                onClick={() => onSelect(i)}
                aria-current={active ? "step" : undefined}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active ? "border-primary bg-primary text-primary-foreground"
                    : past ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:bg-muted/50"}`}
              >
                <span className={`inline-flex items-center justify-center w-4 h-4 rounded-full text-[0.625rem] ${active ? "bg-primary-foreground/20" : past ? "bg-primary/20" : "bg-muted"}`}>
                  {past ? <Check className="w-3 h-3" /> : i + 1}
                </span>
                {s.label}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 h-1 w-full rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </nav>
  );
}
