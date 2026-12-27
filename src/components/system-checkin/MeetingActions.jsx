import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Trash2, CalendarClock, ListChecks, Undo2 } from "lucide-react";
import AlterSearchSelect from "@/components/shared/AlterSearchSelect";
import { newId, normalizeActions, dueStatus, dueLabel, formatDate, openActionItems } from "@/lib/meetingModel";

// Colour + label for how soon an action is due.
const DUE_STYLE = {
  overdue: "text-red-600 dark:text-red-400 bg-red-500/10 border-red-500/30",
  today: "text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/30",
  soon: "text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/30",
  later: "text-muted-foreground bg-muted/40 border-border",
  none: "",
};

export function DueBadge({ item }) {
  const status = dueStatus(item);
  const label = dueLabel(item);
  if (!label || status === "none") return null;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.6875rem] font-medium ${DUE_STYLE[status]}`}>
      <CalendarClock className="w-3 h-3" /> {label}
    </span>
  );
}

export function OwnerChip({ alter }) {
  if (!alter) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-[0.6875rem] font-medium">
      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: alter.color || "#94a3b8" }} />
      {alter.name}
    </span>
  );
}

// Decisions & action items editor for the Plan screen.
export default function MeetingActions({ items, onChange, alters = [], terms }) {
  const list = normalizeActions(items);
  const update = (id, patch) => onChange(list.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const remove = (id) => onChange(list.filter((a) => a.id !== id));
  const add = () => onChange([...list, { id: newId(), text: "", owner_alter_id: null, due: "", done: false }]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2"><ListChecks className="w-5 h-5 text-primary" /> Decisions &amp; actions</CardTitle>
        <CardDescription>What was agreed, who will do it, and by when. Anything left undone shows up again at your next meeting.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {list.length === 0 && (
          <p className="text-sm text-muted-foreground">Nothing yet. Add one thing you agreed on, even something small.</p>
        )}
        {list.map((a, i) => (
          <div key={a.id} className="rounded-xl border border-border/60 p-3 space-y-2">
            <div className="flex items-start gap-2">
              <Checkbox className="mt-2.5" checked={a.done} onCheckedChange={(v) => update(a.id, { done: v === true })} aria-label={`Mark action ${i + 1} done`} />
              <input
                type="text"
                value={a.text}
                onChange={(e) => update(a.id, { text: e.target.value })}
                placeholder="What will happen?"
                aria-label={`Action ${i + 1}`}
                className={`flex-1 min-w-0 px-3 py-2 border border-border rounded-md bg-background text-sm ${a.done ? "line-through text-muted-foreground" : ""}`}
              />
              <Button type="button" variant="ghost" size="icon" className="h-9 w-9 flex-shrink-0" onClick={() => remove(a.id)} aria-label={`Remove action ${i + 1}`}>
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-6">
              <div>
                <p className="text-[0.6875rem] uppercase tracking-wide text-muted-foreground mb-1">Who</p>
                <AlterSearchSelect
                  alters={alters}
                  value={a.owner_alter_id}
                  onChange={(id) => update(a.id, { owner_alter_id: id || null })}
                  terms={terms}
                  placeholder="Anyone"
                  noneLabel="Anyone"
                  buttonClassName="w-full"
                />
              </div>
              <div>
                <p className="text-[0.6875rem] uppercase tracking-wide text-muted-foreground mb-1">By when</p>
                <input
                  type="date"
                  value={a.due}
                  onChange={(e) => update(a.id, { due: e.target.value })}
                  aria-label={`Due date for action ${i + 1}`}
                  className="w-full px-3 py-2 border border-border rounded-md bg-background text-sm"
                />
              </div>
            </div>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={add}>
          <Plus className="w-4 h-4" /> Add decision or action
        </Button>
      </CardContent>
    </Card>
  );
}

// "Follow-ups from earlier meetings": everything still undone, with a
// check to close each one right here. onToggle(meetingId, itemId, done).
export function FollowUps({ meetings, excludeId = null, alters = [], onToggle }) {
  const open = openActionItems(meetings, excludeId);
  const [showAll, setShowAll] = React.useState(false);
  if (open.length === 0) return null;
  const shown = showAll ? open : open.slice(0, 4);
  return (
    <Card className="border-primary/25 bg-primary/5">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2"><Undo2 className="w-4 h-4 text-primary" /> Follow-ups from earlier ({open.length})</CardTitle>
        <CardDescription>Check off what's done. Anything left stays on your list.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {shown.map(({ meetingId, meetingDate, item }) => {
          const owner = alters.find((x) => x.id === item.owner_alter_id);
          return (
            <label key={`${meetingId}:${item.id}`} className="flex items-start gap-2.5 rounded-lg bg-background/70 border border-border/50 p-2.5 cursor-pointer">
              <Checkbox className="mt-0.5" checked={false} onCheckedChange={() => onToggle?.(meetingId, item.id, true)} aria-label={`Mark done: ${item.text}`} />
              <span className="flex-1 min-w-0">
                <span className="block text-sm text-foreground">{item.text}</span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                  <OwnerChip alter={owner} />
                  <DueBadge item={item} />
                  {meetingDate && <span className="text-[0.6875rem] text-muted-foreground">from {formatDate(meetingDate, { month: "short", day: "numeric" })}</span>}
                </span>
              </span>
            </label>
          );
        })}
        {open.length > 4 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show fewer" : `Show all ${open.length}`}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
