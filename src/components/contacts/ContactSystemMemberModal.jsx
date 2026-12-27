import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { MEMBER_COLORS, MEMBER_ROLE_SUGGESTIONS, newMemberId } from "@/lib/pluralContact";

const BLANK = { name: "", pronouns: "", role: "", color: "", description: "", notes: "", here_now: false };

const field = "w-full px-3 py-2 border border-border rounded-md bg-background text-sm";

// Add or edit one member of a contact's system. onSave(member) gets the full
// member object; the page decides where it goes.
export default function ContactSystemMemberModal({ open, onClose, member = null, defaultColor = MEMBER_COLORS[0], onSave }) {
  const [form, setForm] = useState(BLANK);
  const [error, setError] = useState("");
  const isNew = !member;

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm(member ? { ...BLANK, ...member } : { ...BLANK, color: defaultColor });
  }, [open, member, defaultColor]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = () => {
    const name = form.name.trim();
    if (!name) { setError("Give them a name, even a placeholder like “Unknown”."); return; }
    onSave({
      id: member?.id || newMemberId(),
      name,
      pronouns: form.pronouns.trim(),
      role: form.role.trim(),
      color: form.color || defaultColor,
      description: form.description.trim(),
      notes: form.notes.trim(),
      here_now: !!form.here_now,
      pinned: !!member?.pinned,
      created: member?.created || new Date().toISOString(),
    });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add a member" : "Edit member"}</DialogTitle>
          <DialogDescription className="sr-only">Details about one member of this person's system. Only a name is needed.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="member-name" className="text-xs mb-1 block">Name</Label>
            <input id="member-name" className={field} value={form.name} autoFocus
              onChange={(e) => { set("name", e.target.value); if (error) setError(""); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }}
              placeholder="What they go by" />
            {error && <p className="text-xs text-destructive mt-1">{error}</p>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="member-pronouns" className="text-xs mb-1 block">Pronouns</Label>
              <input id="member-pronouns" className={field} value={form.pronouns} onChange={(e) => set("pronouns", e.target.value)} placeholder="they/them" />
            </div>
            <div>
              <Label htmlFor="member-role" className="text-xs mb-1 block">Role</Label>
              <input id="member-role" className={field} value={form.role} onChange={(e) => set("role", e.target.value)} placeholder="Optional" />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MEMBER_ROLE_SUGGESTIONS.map((r) => (
              <button key={r} type="button" onClick={() => set("role", form.role === r ? "" : r)}
                className={`rounded-full border px-2.5 py-0.5 text-xs ${form.role === r ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted/50"}`}>{r}</button>
            ))}
          </div>
          <div>
            <Label className="text-xs mb-1 block">Colour</Label>
            <div className="flex flex-wrap items-center gap-2">
              {MEMBER_COLORS.map((c) => (
                <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={form.color === c}
                  onClick={() => set("color", c)}
                  className={`w-7 h-7 rounded-full border-2 ${form.color === c ? "border-foreground" : "border-transparent"}`} style={{ backgroundColor: c }} />
              ))}
              <input type="color" aria-label="Custom colour" value={/^#[0-9a-f]{6}$/i.test(form.color) ? form.color : "#8b5cf6"}
                onChange={(e) => set("color", e.target.value)} className="w-8 h-8 rounded cursor-pointer bg-transparent" />
            </div>
          </div>
          <div>
            <Label htmlFor="member-about" className="text-xs mb-1 block">About them</Label>
            <textarea id="member-about" className={`${field} h-20 resize-none`} value={form.description}
              onChange={(e) => set("description", e.target.value)} placeholder="Who they are, what they like, how they come across…" />
          </div>
          <div>
            <Label htmlFor="member-notes" className="text-xs mb-1 block">How to talk to them / things to know</Label>
            <textarea id="member-notes" className={`${field} h-20 resize-none`} value={form.notes}
              onChange={(e) => set("notes", e.target.value)} placeholder="Triggers, what helps, what to avoid, boundaries…" />
          </div>
          <label className="flex items-center justify-between gap-2 rounded-lg border border-border/50 px-3 py-2 cursor-pointer">
            <span className="text-sm">Here right now</span>
            <Switch checked={!!form.here_now} onCheckedChange={(v) => set("here_now", v)} />
          </label>
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit}>{isNew ? "Add" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
