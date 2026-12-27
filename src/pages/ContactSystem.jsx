// "Their system" — a page for one plural contact (v0.373.0). You write down,
// by hand, who is in their system. Private to this device; see
// src/lib/pluralContact.js for what is stored and where.
import React, { useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { ArrowLeft, Plus, ListPlus, Search, Pencil, Pin, PinOff, Trash2, ChevronDown, Lock, UserRoundCheck, Sparkles } from "lucide-react";
import { contactDisplayName } from "@/lib/contacts";
import ContactSystemMemberModal from "@/components/contacts/ContactSystemMemberModal";
import {
  MEMBER_COLORS, pluralSystemOf, sortMembers, parseNames, newMemberId,
} from "@/lib/pluralContact";

function Avatar({ member, size = "w-10 h-10" }) {
  return (
    <span className={`${size} rounded-full flex items-center justify-center text-white text-sm font-medium flex-shrink-0`} style={{ backgroundColor: member.color }}>
      {member.name.trim()[0]?.toUpperCase() || "?"}
    </span>
  );
}

function MemberCard({ member, open, onToggle, onEdit, onPin, onHere, onDelete }) {
  const hasDetail = member.description || member.notes;
  return (
    <div className={`rounded-xl border bg-card ${member.here_now ? "border-primary/50" : "border-border/60"}`} data-member-id={member.id}>
      <button type="button" onClick={onToggle} aria-expanded={open}
        className="w-full flex items-center gap-3 p-3 text-left">
        <Avatar member={member} />
        <span className="flex-1 min-w-0">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium truncate">{member.name}</span>
            {member.pinned && <Pin className="w-3 h-3 text-muted-foreground" />}
            {member.here_now && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[0.6875rem] font-medium">
                <UserRoundCheck className="w-3 h-3" /> Here now
              </span>
            )}
          </span>
          <span className="block text-xs text-muted-foreground truncate">
            {[member.pronouns, member.role].filter(Boolean).join(" · ") || "No details yet"}
          </span>
        </span>
        <ChevronDown className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-3 pb-3 pt-0 space-y-3 border-t border-border/40">
          {member.description && (
            <div className="pt-3">
              <p className="text-[0.6875rem] uppercase tracking-wide text-muted-foreground mb-0.5">About them</p>
              <p className="text-sm whitespace-pre-wrap break-words">{member.description}</p>
            </div>
          )}
          {member.notes && (
            <div className={member.description ? "" : "pt-3"}>
              <p className="text-[0.6875rem] uppercase tracking-wide text-muted-foreground mb-0.5">How to talk to them / things to know</p>
              <p className="text-sm whitespace-pre-wrap break-words">{member.notes}</p>
            </div>
          )}
          {!hasDetail && <p className="text-sm text-muted-foreground pt-3">Nothing written yet. Edit to add what you know.</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={member.here_now ? "default" : "outline"} className="gap-1.5" onClick={onHere}>
              <UserRoundCheck className="w-3.5 h-3.5" /> {member.here_now ? "Here now" : "Mark here now"}
            </Button>
            <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={onEdit}><Pencil className="w-3.5 h-3.5" /> Edit</Button>
            <Button type="button" size="sm" variant="ghost" className="gap-1.5" onClick={onPin}>
              {member.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />} {member.pinned ? "Unpin" : "Pin"}
            </Button>
            <Button type="button" size="sm" variant="ghost" className="gap-1.5 text-destructive" onClick={onDelete}><Trash2 className="w-3.5 h-3.5" /> Remove</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ContactSystem() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: contacts = [], isLoading } = useQuery({ queryKey: ["contacts"], queryFn: () => base44.entities.Contact.list() });
  const contact = contacts.find((c) => c.id === id) || null;

  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState(null);
  const [modal, setModal] = useState(null); // { member|null }
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [infoOpen, setInfoOpen] = useState(false);
  const [info, setInfo] = useState({ name: "", description: "" });

  const system = useMemo(() => pluralSystemOf(contact), [contact]);
  const members = system.members;
  const sorted = useMemo(() => sortMembers(members), [members]);
  const q = search.trim().toLowerCase();
  const shown = q
    ? sorted.filter((m) => [m.name, m.pronouns, m.role, m.description].join(" ").toLowerCase().includes(q))
    : sorted;
  const here = sorted.filter((m) => m.here_now && m.name.trim());

  if (isLoading) return <div className="max-w-2xl mx-auto px-2 py-10 text-center text-muted-foreground text-sm">Loading…</div>;
  if (!contact) {
    return (
      <div className="max-w-2xl mx-auto px-2 py-10 text-center">
        <p className="text-sm text-muted-foreground mb-3">This contact doesn't exist (or was deleted).</p>
        <Button variant="outline" onClick={() => navigate("/contacts")}>Back to Contacts</Button>
      </div>
    );
  }

  const name = contactDisplayName(contact);

  const save = async (nextSystem, next = {}) => {
    try {
      await base44.entities.Contact.update(contact.id, { is_plural: true, plural_system: nextSystem, ...next });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
    } catch (e) {
      toast.error(e?.message || "Couldn't save that.");
    }
  };
  const saveMembers = (nextMembers) => save({ ...system, members: nextMembers });
  const patchMember = (mid, patch) => saveMembers(members.map((m) => (m.id === mid ? { ...m, ...patch } : m)));

  const onSaveMember = async (member) => {
    const exists = members.some((m) => m.id === member.id);
    await saveMembers(exists ? members.map((m) => (m.id === member.id ? member : m)) : [...members, member]);
    setModal(null);
    setOpenId(member.id);
  };

  const onDelete = (member) => {
    const before = members;
    saveMembers(members.filter((m) => m.id !== member.id));
    toast(`Removed ${member.name}`, { action: { label: "Undo", onClick: () => saveMembers(before) } });
  };

  const addSeveral = async () => {
    const existing = new Set(members.map((m) => m.name.trim().toLowerCase()));
    const names = parseNames(bulkText).filter((n) => !existing.has(n.toLowerCase()));
    if (names.length === 0) { toast.error("Type or paste some new names, one per line."); return; }
    const added = names.map((n, i) => ({
      id: newMemberId(), name: n, pronouns: "", role: "", color: MEMBER_COLORS[(members.length + i) % MEMBER_COLORS.length],
      description: "", notes: "", here_now: false, pinned: false, created: new Date().toISOString(),
    }));
    await saveMembers([...members, ...added]);
    setBulkText(""); setBulkOpen(false);
    toast.success(`Added ${added.length} ${added.length === 1 ? "member" : "members"}`);
  };

  const openInfo = () => { setInfo({ name: system.name, description: system.description }); setInfoOpen(true); };
  const saveInfo = async () => {
    await save({ ...system, name: info.name.trim(), description: info.description.trim() });
    setInfoOpen(false);
  };

  const titleName = system.name.trim() || `${name}'s system`;

  return (
    <div className="max-w-2xl mx-auto px-1 pb-12">
      <div className="flex items-center justify-between pt-1 mb-4">
        <button type="button" onClick={() => navigate(`/contacts/${contact.id}`)} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" /> {name}
        </button>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={openInfo}><Pencil className="w-3.5 h-3.5" /> System info</Button>
      </div>

      <div className="mb-4">
        <h1 className="font-display text-3xl font-semibold text-foreground">{titleName}</h1>
        {system.description
          ? <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">{system.description}</p>
          : <p className="text-sm text-muted-foreground mt-1">The people in {name}'s system, as you know them.</p>}
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground/80"><Lock className="w-3 h-3" /> Your own notes, kept on this device only.</p>
      </div>

      {here.length > 0 && (
        <div className="mb-4 rounded-2xl border border-primary/30 bg-primary/5 p-3">
          <p className="text-xs font-medium text-primary mb-2 flex items-center gap-1.5"><UserRoundCheck className="w-3.5 h-3.5" /> Here right now</p>
          <div className="flex flex-wrap gap-2">
            {here.map((m) => (
              <button key={m.id} type="button" onClick={() => setOpenId(m.id)} className="inline-flex items-center gap-1.5 rounded-full bg-background border border-border px-2.5 py-1 text-sm">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.color }} /> {m.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <Button size="sm" className="gap-1.5 rounded-full" onClick={() => setModal({ member: null })}><Plus className="w-4 h-4" /> Add member</Button>
        <Button size="sm" variant="outline" className="gap-1.5 rounded-full" onClick={() => setBulkOpen(true)}><ListPlus className="w-4 h-4" /> Add several</Button>
        <span className="text-xs text-muted-foreground ml-auto">{members.length} {members.length === 1 ? "member" : "members"}</span>
      </div>

      {members.length > 6 && (
        <div className="flex items-center gap-1.5 bg-card border border-border/60 rounded-full px-3 h-9 mb-3">
          <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search members…" aria-label="Search members"
            className="flex-1 bg-transparent outline-none text-sm min-w-0" />
        </div>
      )}

      {members.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center space-y-2">
          <Sparkles className="w-6 h-6 text-primary mx-auto" />
          <p className="text-sm font-medium">No one added yet</p>
          <p className="text-sm text-muted-foreground">Add the members you know about, even just a name. You can fill in the rest whenever you learn it.</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">No one matches “{search}”.</p>
      ) : (
        <div className="space-y-2">
          {shown.map((m) => (
            <MemberCard key={m.id} member={m} open={openId === m.id}
              onToggle={() => setOpenId(openId === m.id ? null : m.id)}
              onEdit={() => setModal({ member: m })}
              onPin={() => patchMember(m.id, { pinned: !m.pinned })}
              onHere={() => patchMember(m.id, { here_now: !m.here_now })}
              onDelete={() => onDelete(m)} />
          ))}
        </div>
      )}

      <ContactSystemMemberModal
        open={!!modal}
        member={modal?.member || null}
        defaultColor={MEMBER_COLORS[members.length % MEMBER_COLORS.length]}
        onClose={() => setModal(null)}
        onSave={onSaveMember}
      />

      <Dialog open={bulkOpen} onOpenChange={(v) => { if (!v) setBulkOpen(false); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add several members</DialogTitle></DialogHeader>
          <DialogDescription>One name per line (commas work too). You can add details to each one afterwards.</DialogDescription>
          <textarea aria-label="Member names" value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={"Mira\nJo\nSam"}
            className="w-full h-36 px-3 py-2 border border-border rounded-md bg-background text-sm resize-none" />
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setBulkOpen(false)}>Cancel</Button>
            <Button onClick={addSeveral}>Add</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={infoOpen} onOpenChange={(v) => { if (!v) setInfoOpen(false); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>System info</DialogTitle></DialogHeader>
          <DialogDescription className="sr-only">The name and notes for this whole system.</DialogDescription>
          <div className="space-y-3">
            <div>
              <label htmlFor="sys-name" className="text-xs mb-1 block text-muted-foreground">What they call their system</label>
              <input id="sys-name" value={info.name} onChange={(e) => setInfo((f) => ({ ...f, name: e.target.value }))} placeholder={`${name}'s system`}
                className="w-full px-3 py-2 border border-border rounded-md bg-background text-sm" />
            </div>
            <div>
              <label htmlFor="sys-desc" className="text-xs mb-1 block text-muted-foreground">Notes about the system as a whole</label>
              <textarea id="sys-desc" value={info.description} onChange={(e) => setInfo((f) => ({ ...f, description: e.target.value }))}
                placeholder="How they describe themselves, how switching works, what they've told you…"
                className="w-full h-28 px-3 py-2 border border-border rounded-md bg-background text-sm resize-none" />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setInfoOpen(false)}>Cancel</Button>
            <Button onClick={saveInfo}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
