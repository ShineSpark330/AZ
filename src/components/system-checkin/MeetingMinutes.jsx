import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { CheckCircle2, Users, MessageSquare, CalendarDays, UserRound } from "lucide-react";
import RichText from "@/components/shared/RichText";
import { renderRichContent } from "@/lib/renderBulletinContent";
import { normalizeParticipants } from "@/components/system-checkin/MeetingParticipantsSection";
import { normalizeDialogue } from "@/components/system-checkin/MeetingDialogue";
import { DueBadge, OwnerChip } from "@/components/system-checkin/MeetingActions";
import {
  meetingType, meetingDate, formatDate, formatDateStr, daysUntil,
  normalizeTopics, normalizeActions, TOPIC_OUTCOMES,
} from "@/lib/meetingModel";

const OUTCOME_STYLE = {
  decided: "bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/30",
  parked: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
  open: "bg-muted/50 text-muted-foreground border-border",
};

function Section({ title, icon: Icon, children }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
        {Icon && <Icon className="w-3.5 h-3.5" />}{title}
      </h2>
      {children}
    </section>
  );
}

function Tick({ children }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-green-600 dark:text-green-400">
      <CheckCircle2 className="w-3.5 h-3.5" /> {children}
    </span>
  );
}

// Read-only "minutes" for a meeting, in the order a meeting actually runs:
// who was there, what was decided, what was discussed, how everyone was,
// then the ritual notes.
export default function MeetingMinutes({ meeting, alters = [], groups = [], terms, onToggleAction }) {
  const type = meetingType(meeting.meeting_type);
  const facilitator = alters.find((a) => a.id === meeting.facilitator_alter_id);
  const participants = normalizeParticipants(meeting.participants);
  const legacyPresent = Array.isArray(meeting.step2_notice?.alters_present) ? meeting.step2_notice.alters_present : [];
  const presentIds = [...new Set([...participants.map((p) => p.alter_id), ...legacyPresent])];
  const topics = normalizeTopics(meeting.topics).filter((t) => t.title.trim() || t.notes.trim());
  const actions = normalizeActions(meeting.action_items).filter((a) => a.text.trim());
  const doneCount = actions.filter((a) => a.done).length;
  const dialogue = normalizeDialogue(meeting.dialogue);
  const s1 = meeting.step1_arrive, s2 = meeting.step2_notice, s3 = meeting.step3_greet, s4 = meeting.step4_share, s5 = meeting.step5_closing;
  const feelings = Array.isArray(s2?.feelings) ? s2.feelings.join(", ") : (typeof s2?.feelings === "string" ? s2.feelings : "");
  const nextDays = meeting.next_meeting_date ? daysUntil(meeting.next_meeting_date) : null;
  const hasRound = feelings || s2?.sensations || s2?.notes || participants.length > 0;
  const hasRitual = s1?.breaths_taken || s1?.notes || s3?.notes || s4?.invitation_given || s4?.notes || s5?.gratitude_expressed || s5?.reminder_given || s5?.notes;

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Summary */}
      <div className="rounded-2xl border border-border/60 bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {type && <span className="rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-xs font-medium">{type.label}</span>}
          {facilitator && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><UserRound className="w-3.5 h-3.5" /> Led by <OwnerChip alter={facilitator} /></span>
          )}
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <span><strong>{presentIds.length}</strong> <span className="text-muted-foreground">present</span></span>
          <span><strong>{topics.length}</strong> <span className="text-muted-foreground">{topics.length === 1 ? "topic" : "topics"}</span></span>
          <span><strong>{doneCount}/{actions.length}</strong> <span className="text-muted-foreground">actions done</span></span>
        </div>
      </div>

      {presentIds.length > 0 && (
        <Section title="Present" icon={Users}>
          <div className="flex flex-wrap gap-1.5">
            {presentIds.map((id) => {
              const alter = alters.find((a) => a.id === id) || groups.find((g) => g.id === id);
              return (
                <span key={id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border border-border"
                  style={{ backgroundColor: alter?.color ? `${alter.color}20` : undefined, color: alter?.color || undefined }}>
                  {alter?.name || "Unknown"}
                </span>
              );
            })}
          </div>
        </Section>
      )}

      {actions.length > 0 && (
        <Section title="Decisions & actions">
          <Card><CardContent className="p-3 space-y-2">
            {actions.map((a) => (
              <label key={a.id} className={`flex items-start gap-2.5 rounded-lg p-1.5 ${onToggleAction ? "cursor-pointer hover:bg-muted/30" : ""}`}>
                <Checkbox className="mt-0.5" checked={a.done} disabled={!onToggleAction}
                  onCheckedChange={(v) => onToggleAction?.(a.id, v === true)} aria-label={`Done: ${a.text}`} />
                <span className="flex-1 min-w-0">
                  <span className={`block text-sm ${a.done ? "line-through text-muted-foreground" : "text-foreground"}`}>{a.text}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    <OwnerChip alter={alters.find((x) => x.id === a.owner_alter_id)} />
                    <DueBadge item={a} />
                  </span>
                </span>
              </label>
            ))}
          </CardContent></Card>
        </Section>
      )}

      {topics.length > 0 && (
        <Section title="Topics">
          <div className="space-y-2">
            {topics.map((t) => {
              const o = TOPIC_OUTCOMES.find((x) => x.id === t.outcome);
              return (
                <Card key={t.id}><CardContent className="p-3 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-foreground">{t.title || "Untitled topic"}</p>
                    {o && t.outcome !== "open" && (
                      <span className={`flex-shrink-0 rounded-full border px-2 py-0.5 text-[0.6875rem] font-medium ${OUTCOME_STYLE[t.outcome]}`}>{o.label}</span>
                    )}
                  </div>
                  {t.notes && <div className="text-sm text-foreground"><RichText content={t.notes} alters={alters} /></div>}
                </CardContent></Card>
              );
            })}
          </div>
        </Section>
      )}

      {hasRound && (
        <Section title="Check-in round">
          <Card><CardContent className="p-3 space-y-3">
            {feelings && <p className="text-sm"><span className="text-xs text-muted-foreground">Feelings: </span>{feelings}</p>}
            {s2?.sensations && <p className="text-sm"><span className="text-xs text-muted-foreground">Sensations: </span>{s2.sensations}</p>}
            {s2?.notes && <div className="text-sm"><RichText content={s2.notes} /></div>}
            {participants.map((p) => {
              const alter = alters.find((a) => a.id === p.alter_id);
              const syms = Array.isArray(p.symptoms) ? p.symptoms : [];
              return (
                <div key={p.alter_id} className="rounded-lg border border-border/40 p-2.5 space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: alter?.color || "#94a3b8" }} />
                    {alter?.name || "Unknown"}
                  </span>
                  {(p.emotions || []).length > 0 && <p className="text-sm"><span className="text-xs text-muted-foreground">Feelings: </span>{p.emotions.join(", ")}</p>}
                  {syms.length > 0 && (
                    <p className="text-sm"><span className="text-xs text-muted-foreground">Symptoms: </span>
                      {syms.map((s) => `${s.label}${s.value != null && s.type !== "boolean" ? ` (${s.value})` : ""}`).join(", ")}
                    </p>
                  )}
                  {(p.note || "").trim() && <div className="text-sm"><RichText content={p.note} /></div>}
                </div>
              );
            })}
          </CardContent></Card>
        </Section>
      )}

      {hasRitual && (
        <Section title="Ritual notes">
          <Card><CardContent className="p-3 space-y-3">
            {(s1?.breaths_taken || s1?.notes) && (
              <div className="space-y-1"><p className="text-xs font-semibold text-muted-foreground">Arrive</p>
                {s1.breaths_taken && <Tick>Breaths taken</Tick>}
                {s1.notes && <div className="text-sm"><RichText content={s1.notes} /></div>}</div>
            )}
            {s3?.notes && (
              <div className="space-y-1"><p className="text-xs font-semibold text-muted-foreground">Greet</p>
                <div className="text-sm"><RichText content={s3.notes} alters={alters} /></div></div>
            )}
            {(s4?.invitation_given || s4?.notes) && (
              <div className="space-y-1"><p className="text-xs font-semibold text-muted-foreground">Share</p>
                {s4.invitation_given && <Tick>Invitation given</Tick>}
                {s4.notes && <div className="text-sm"><RichText content={s4.notes} alters={alters} /></div>}</div>
            )}
            {(s5?.gratitude_expressed || s5?.reminder_given || s5?.notes) && (
              <div className="space-y-1"><p className="text-xs font-semibold text-muted-foreground">Closing</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {s5.gratitude_expressed && <Tick>Gratitude expressed</Tick>}
                  {s5.reminder_given && <Tick>Reminder given</Tick>}
                </div>
                {s5.notes && <div className="text-sm"><RichText content={s5.notes} alters={alters} /></div>}</div>
            )}
          </CardContent></Card>
        </Section>
      )}

      {dialogue.length > 0 && (
        <Section title="Open dialogue" icon={MessageSquare}>
          <Card><CardContent className="p-3 space-y-2">
            {dialogue.map((m) => {
              const ids = (m.author_alter_ids && m.author_alter_ids.length > 0) ? m.author_alter_ids : (m.alter_id ? [m.alter_id] : []);
              const authors = ids.map((id) => alters.find((a) => a.id === id)).filter(Boolean);
              const label = authors.length > 0 ? authors.map((a) => a.name).join(", ") : terms.System;
              return (
                <div key={m.id} className="text-sm">
                  <span className="font-semibold" style={{ color: authors[0]?.color || undefined }}>{label}</span>
                  <span className="text-muted-foreground text-xs"> · {new Date(m.timestamp).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
                  <div className={`wysiwyg-content whitespace-pre-wrap break-words ${m.deleted_at ? "italic text-muted-foreground" : "text-foreground"}`}>
                    {m.deleted_at ? "[message deleted]" : renderRichContent(m.text, { terms })}
                  </div>
                </div>
              );
            })}
          </CardContent></Card>
        </Section>
      )}

      {meeting.next_meeting_date && (
        <Section title="Next meeting" icon={CalendarDays}>
          <p className="text-sm text-foreground">
            {formatDateStr(meeting.next_meeting_date, { weekday: "long", month: "long", day: "numeric" })}
            {nextDays != null && nextDays >= 0 && (
              <span className="text-muted-foreground"> · {nextDays === 0 ? "today" : nextDays === 1 ? "tomorrow" : `in ${nextDays} days`}</span>
            )}
          </p>
        </Section>
      )}

      {!actions.length && !topics.length && !hasRound && !hasRitual && dialogue.length === 0 && (
        <p className="text-sm text-muted-foreground">Nothing was written for this meeting. Showing up still counts.</p>
      )}
      <p className="text-[0.6875rem] text-muted-foreground/70 italic">
        Ritual adapted from the 5 Minute System Check-In by Monika Ostroff, LICSW, CEDS-S / Healing My Parts. Meeting {formatDate(meetingDate(meeting), { month: "short", day: "numeric", year: "numeric" })}.
      </p>
    </div>
  );
}
