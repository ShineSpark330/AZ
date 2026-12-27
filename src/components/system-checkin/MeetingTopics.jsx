import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, ClipboardList, ArrowUp, ArrowDown } from "lucide-react";
import MentionTextarea from "@/components/shared/MentionTextarea";
import { MEETING_TYPES, TOPIC_OUTCOMES, newId, normalizeTopics, meetingType } from "@/lib/meetingModel";

// Agenda / topics for the Plan screen. Suggested topics come from the meeting
// type (Planning, Support & repair) and add with one tap.
export default function MeetingTopics({ topics, onChange, type, alters = [] }) {
  const list = normalizeTopics(topics);
  const prompts = (meetingType(type) || MEETING_TYPES[0]).prompts;
  const unused = prompts.filter((p) => !list.some((t) => t.title.trim().toLowerCase() === p.toLowerCase()));

  const update = (id, patch) => onChange(list.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const remove = (id) => onChange(list.filter((t) => t.id !== id));
  const add = (title = "") => onChange([...list, { id: newId(), title, notes: "", outcome: "open" }]);
  const move = (index, dir) => {
    const to = index + dir;
    if (to < 0 || to >= list.length) return;
    const next = list.slice();
    [next[index], next[to]] = [next[to], next[index]];
    onChange(next);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2"><ClipboardList className="w-5 h-5 text-primary" /> Topics</CardTitle>
        <CardDescription>What you want to talk about, and how each one ended up.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {unused.length > 0 && (
          <div>
            <p className="text-[0.6875rem] uppercase tracking-wide text-muted-foreground mb-1.5">Suggestions</p>
            <div className="flex flex-wrap gap-1.5">
              {unused.map((p) => (
                <button key={p} type="button" onClick={() => add(p)}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-primary/40 px-2.5 py-1 text-xs text-primary hover:bg-primary/5">
                  <Plus className="w-3 h-3" /> {p}
                </button>
              ))}
            </div>
          </div>
        )}
        {list.length === 0 && unused.length === 0 && (
          <p className="text-sm text-muted-foreground">No topics. Add one if there's something to talk through.</p>
        )}
        {list.map((t, i) => (
          <div key={t.id} className="rounded-xl border border-border/60 p-3 space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={t.title}
                onChange={(e) => update(t.id, { title: e.target.value })}
                placeholder="Topic"
                aria-label={`Topic ${i + 1}`}
                className="flex-1 min-w-0 px-3 py-2 border border-border rounded-md bg-background text-sm font-medium"
              />
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUp className="w-4 h-4" /></Button>
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Move down"><ArrowDown className="w-4 h-4" /></Button>
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => remove(t.id)} aria-label={`Remove topic ${i + 1}`}><Trash2 className="w-4 h-4" /></Button>
            </div>
            <MentionTextarea
              signposts
              value={t.notes}
              onChange={(v) => update(t.id, { notes: v })}
              alters={alters}
              placeholder="What was said, what came up…"
              className="resize-none h-20"
            />
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Outcome for topic ${i + 1}`}>
              {TOPIC_OUTCOMES.map((o) => (
                <button key={o.id} type="button" role="radio" aria-checked={t.outcome === o.id}
                  onClick={() => update(t.id, { outcome: o.id })}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${t.outcome === o.id ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-muted/50"}`}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => add("")}>
          <Plus className="w-4 h-4" /> Add topic
        </Button>
      </CardContent>
    </Card>
  );
}
