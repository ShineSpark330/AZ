import { MedicalDisclaimerFooter } from "@/components/shared/MedicalDisclaimer";
import { prepareAuthoredText, isLogCommandError } from "@/lib/authoredText";
import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { logEmotionCheckIn } from "@/lib/checkinEntry";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTerms } from "@/lib/useTerms";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, ArrowRight, Save, Plus, Pencil, Eye, MessageSquare, Trash2, Copy, CalendarDays, Users, ListChecks, ClipboardList } from "lucide-react";
import RowMenu from "@/components/shared/RowMenu";
import { deleteWithUndo } from "@/lib/undoDelete";
import { toast } from "sonner";
import { motion } from "framer-motion";
import CheckInStep1 from "@/components/system-checkin/CheckInStep1";
import CheckInStep2 from "@/components/system-checkin/CheckInStep2";
import CheckInStep3 from "@/components/system-checkin/CheckInStep3";
import CheckInStep4 from "@/components/system-checkin/CheckInStep4";
import CheckInStep5 from "@/components/system-checkin/CheckInStep5";
import MeetingParticipantsSection, { normalizeParticipants } from "@/components/system-checkin/MeetingParticipantsSection";
import MeetingDialogue from "@/components/system-checkin/MeetingDialogue";
import MeetingStepper from "@/components/system-checkin/MeetingStepper";
import MeetingTopics from "@/components/system-checkin/MeetingTopics";
import MeetingActions, { FollowUps } from "@/components/system-checkin/MeetingActions";
import MeetingMinutes from "@/components/system-checkin/MeetingMinutes";
import AlterSearchSelect from "@/components/shared/AlterSearchSelect";
import {
  MEETING_TYPES, meetingType, meetingDate, formatDate, formatDateStr, daysUntil, todayStr,
  normalizeTopics, normalizeActions, nextMeetingDate, meetingMinutesText,
} from "@/lib/meetingModel";
import { saveMentions } from "@/lib/mentionUtils";
import { useMentionHighlight } from "@/lib/useMentionHighlight";
import { an } from "@/lib/articles";
import { sharedList } from "@/lib/sharedLists";

// In-progress meeting draft. A meeting being created/edited lives in component
// state, so navigating away (e.g. to Settings) and back used to drop you on the
// meetings list with the whole meeting lost. We mirror the draft to localStorage
// while you're in the editor and restore it on return, so the meeting is never
// lost to a stray navigation. Cleared on save or an explicit Back/Cancel.
const MEETING_DRAFT_KEY = "symphony_meeting_draft_v1";
function clearMeetingDraft() {
  try { localStorage.removeItem(MEETING_DRAFT_KEY); } catch { /* ignore */ }
}

const MEETING_STEPS = [
  { id: "start", label: "Start" },
  { id: "notice", label: "Notice" },
  { id: "share", label: "Share" },
  { id: "plan", label: "Plan" },
  { id: "close", label: "Close" },
];

export default function SystemCheckInPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const terms = useTerms();
  const [view, setView] = useState("list"); // "list" | "create" | "edit"
  const [currentCheckIn, setCurrentCheckIn] = useState(null);
  const [formData, setFormData] = useState({});
  // Set when a restored draft was mid-edit of an existing meeting, so we can
  // re-attach `currentCheckIn` once the list loads (mirrors the pendingId path).
  const [pendingDraftEditId, setPendingDraftEditId] = useState(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);

  const { data: checkIns = [] } = useQuery({
    ...sharedList("systemCheckIns"),
  });

  const { data: alters = [] } = useQuery({
    queryKey: ["alters"],
    queryFn: () => base44.entities.Alter.list(),
  });

  const { data: groups = [] } = useQuery({
    queryKey: ["groups"],
    queryFn: () => base44.entities.Group.list(),
  });

  // Open specific check-in if ?id= URL param is present — view mode by default
  const [pendingId] = useState(() => new URLSearchParams(window.location.search).get('id'));
  React.useEffect(() => {
    if (pendingId && checkIns.length > 0 && view === "list") {
      const ci = checkIns.find(c => c.id === pendingId);
      if (ci) { setCurrentCheckIn(ci); setFormData(ci); setView("view"); }
    }
  }, [pendingId, checkIns.length]);

  // Restore an in-progress meeting draft on mount (unless we're deep-linking to
  // a specific saved meeting via ?id=). This is what makes a meeting survive
  // navigating to Settings and back.
  useEffect(() => {
    if (draftRestored) return;
    setDraftRestored(true);
    if (pendingId) return; // explicit deep-link wins over a stale draft
    try {
      const raw = localStorage.getItem(MEETING_DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (draft && draft.formData && typeof draft.formData === "object") {
        setFormData(draft.formData);
        if (draft.currentCheckInId) setPendingDraftEditId(draft.currentCheckInId);
        setView("create");
      }
    } catch { /* corrupt draft — ignore */ }
  }, [draftRestored, pendingId]);

  // Re-attach the edited meeting record to a restored edit-in-progress draft.
  useEffect(() => {
    if (pendingDraftEditId && checkIns.length > 0 && !currentCheckIn) {
      const ci = checkIns.find((c) => c.id === pendingDraftEditId);
      if (ci) setCurrentCheckIn(ci);
      setPendingDraftEditId(null);
    }
  }, [pendingDraftEditId, checkIns, currentCheckIn]);

  // Mirror the in-progress draft to localStorage whenever the editor is open.
  useEffect(() => {
    if (view !== "create") return;
    try {
      localStorage.setItem(MEETING_DRAFT_KEY, JSON.stringify({
        formData,
        currentCheckInId: currentCheckIn?.id || null,
      }));
    } catch { /* quota/disabled — non-fatal */ }
  }, [view, formData, currentCheckIn]);

  // Highlight check-in on arrival from mention
  useMentionHighlight("id", checkIns.length > 0 && view === "view");

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.SystemCheckIn.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["systemCheckIns"] });
      toast.success("Check-in saved!");
      clearMeetingDraft();
      setFormData({});
      setView("list");
    },
    onError: (err) => toast.error(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: (data) => base44.entities.SystemCheckIn.update(currentCheckIn.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["systemCheckIns"] });
      toast.success("Check-in updated!");
      clearMeetingDraft();
      setFormData({});
      setCurrentCheckIn(null);
      setView("list");
    },
    onError: (err) => toast.error(err.message),
  });

  const handleSave = async () => {
    // Every field is optional — including the date. If somehow empty, default
    // to today rather than blocking the save.
    if (!formData.date) {
      const now = new Date();
      const localDate = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
      formData.date = localDate;
    }

    // Transform any "/w @name [secret]" in the step notes into a whisper bar
    // (no brackets warns first — a check-in note is a personal record). The
    // @recipients are still caught by saveMentions below (it runs on the
    // original text, which still contains the @names), so they're notified.
    const dataToSave = { ...formData };
    let meetingAuthorId = null;
    for (const key of ["step1_arrive", "step2_notice", "step3_greet", "step4_share", "step5_closing"]) {
      const step = dataToSave[key];
      if (step?.notes) {
        let prepared;
        try { prepared = await prepareAuthoredText(step.notes, { alters, terms, surfaceLabel: "check-in note" }); }
        catch (e) { if (isLogCommandError(e)) { toast.error(e.message); return; } throw e; }
        if (prepared === null) return; // user backed out of the whole-blur warning
        dataToSave[key] = { ...step, notes: prepared.content, author_alter_ids: prepared.authorIds };
        if (!meetingAuthorId && prepared.authorIds[0]) meetingAuthorId = prepared.authorIds[0];
      }
    }

    const allStepContent = [
      formData.step3_greet?.notes,
      formData.step4_share?.notes,
      formData.step5_closing?.notes,
    ].filter(Boolean).join(" ");

    if (currentCheckIn) {
      updateMutation.mutate(dataToSave);
      // Save mentions for existing check-in
      if (allStepContent && alters.length > 0) {
        await saveMentions({
          content: allStepContent,
          alters,
          sourceType: "checkin",
          sourceId: currentCheckIn.id,
          sourceLabel: "System Check-In",
          navigatePath: `/system-checkin?id=${currentCheckIn.id}`,
          authorAlterId: meetingAuthorId,
        });
      }
    } else {
      // Create new and then save mentions with the returned ID
      const newCheckIn = await base44.entities.SystemCheckIn.create(dataToSave);
      queryClient.invalidateQueries({ queryKey: ["systemCheckIns"] });
      if (allStepContent && alters.length > 0) {
        await saveMentions({
          content: allStepContent,
          alters,
          sourceType: "checkin",
          sourceId: newCheckIn.id,
          sourceLabel: "System Check-In",
          navigatePath: `/system-checkin?id=${newCheckIn.id}`,
          authorAlterId: meetingAuthorId,
        });
      }
      // Per-participant feelings → EmotionCheckIn, attributed to that alter,
      // so a meeting participant's emotions show up in analytics / the
      // check-in log exactly like a Quick Check-In does. Each participant
      // gets its own row (their feelings are recorded separately).
      await syncParticipantEmotions(formData.participants);
      // Who's near comes from the "Notice who's near" section; old drafts
      // may still carry step2_notice.alters_present, so fold both together.
      const participantIds = normalizeParticipants(formData.participants).map((p) => p.alter_id);
      const legacyPresent = formData.step2_notice?.alters_present || [];
      const presentIds = [...new Set([...participantIds, ...legacyPresent])].filter((id) => alters.some((a) => a.id === id));
      await syncStep2Feelings(presentIds);
      toast.success("Check-in saved!");
      setFormData({});
      setView("list");
      return;
    }
    // Editing an existing meeting stops here. A past meeting never touches
    // the live front (this used to close every co-fronter's session and
    // write the legacy primary/co-fronter shape onto a per-alter session),
    // and its feelings were already logged when it was first saved.
  };

  // Step 2 "Feelings noticed" → one system-wide EmotionCheckIn so the
  // meeting's feelings appear in analytics, the check-in log and reports
  // exactly like a Quick Check-In does. New meetings only.
  //
  // Legacy back-compat: Step 2 used to store feelings as a comma/
  // semicolon-separated string instead of an array.
  const syncStep2Feelings = async (alterIds) => {
    const feelings = formData.step2_notice?.feelings;
    let emotionLabels = [];
    if (Array.isArray(feelings)) {
      emotionLabels = feelings.filter((s) => typeof s === "string" && s.trim()).map((s) => s.trim());
    } else if (typeof feelings === "string" && feelings.trim()) {
      emotionLabels = feelings.split(/[,;]+/).map(s => s.trim()).filter(Boolean);
    }
    if (emotionLabels.length === 0) return;
    const sensations = (formData.step2_notice?.sensations || "").trim();
    const stepNotes = (formData.step2_notice?.notes || "").trim();
    const noteParts = ["From system check-in"];
    if (sensations) noteParts.push(`Sensations: ${sensations}`);
    if (stepNotes) noteParts.push(`Notes: ${stepNotes}`);
    try {
      await logEmotionCheckIn({
        emotions: emotionLabels,
        frontingAlterIds: alterIds,
        note: noteParts.join(". "),
      });
      queryClient.invalidateQueries({ queryKey: ["emotionCheckIns"] });
    } catch (e) {
      console.error("Failed to save check-in emotions", e);
      toast.error("Couldn't save your emotions to the log.");
    }
  };

  // Per-participant feelings → EmotionCheckIn, one row per participant,
  // attributed to that alter. Only the new-meeting save path calls this
  // (so re-editing an old meeting doesn't duplicate rows).
  const syncParticipantEmotions = async (participants) => {
    const list = Array.isArray(participants) ? participants : [];
    let created = false;
    let failed = 0;
    for (const p of list) {
      const emos = Array.isArray(p?.emotions) ? p.emotions.filter((s) => typeof s === "string" && s.trim()) : [];
      if (!p?.alter_id || emos.length === 0) continue;
      const noteBits = ["From system meeting"];
      if ((p.note || "").trim()) noteBits.push(p.note.trim());
      try {
        await logEmotionCheckIn({
          emotions: emos,
          frontingAlterIds: [p.alter_id],
          alter_id: p.alter_id,
          note: noteBits.join(". "),
        });
        created = true;
      } catch (e) {
        console.error("Failed to save a participant's emotions", e);
        failed += 1;
      }
    }
    if (created) queryClient.invalidateQueries({ queryKey: ["emotionCheckIns"] });
    if (failed > 0) toast.error(`Couldn't save emotions for ${failed} participant${failed === 1 ? "" : "s"}.`);
  };

  const handleNewCheckIn = () => {
    setCurrentCheckIn(null);
    setFormData({ date: todayStr(), meeting_type: "checkin" });
    setStepIdx(0);
    setView("create");
  };

  const handleEdit = (checkIn) => {
    setCurrentCheckIn(checkIn);
    setFormData(checkIn);
    setStepIdx(0);
    setView("create");
  };

  // Straight to the trash, with Undo on the toast (UI critique H3).
  const handleDelete = (id) => deleteWithUndo({
    label: "Meeting deleted",
    run: () => base44.entities.SystemCheckIn.delete(id),
    refresh: () => queryClient.invalidateQueries({ queryKey: ["systemCheckIns"] }),
  });

  const handleView = (checkIn) => {
    setCurrentCheckIn(checkIn);
    setFormData(checkIn);
    setView("view");
  };

  // Always show the freshest copy of the meeting being viewed (checking an
  // action off updates the list, and this keeps the minutes in step).
  const viewMeeting = (currentCheckIn && checkIns.find((c) => c.id === currentCheckIn.id)) || currentCheckIn;

  // Tick / untick an action item on any saved meeting (used by Follow-ups and
  // the minutes). Saves straight away; only action_items is written.
  const toggleAction = async (meetingId, itemId, done) => {
    const meeting = checkIns.find((c) => c.id === meetingId);
    if (!meeting) return;
    const next = normalizeActions(meeting.action_items).map((a) => (a.id === itemId ? { ...a, done } : a));
    try {
      await base44.entities.SystemCheckIn.update(meetingId, { action_items: next });
      queryClient.invalidateQueries({ queryKey: ["systemCheckIns"] });
      if (done) toast.success("Marked done");
    } catch (e) {
      toast.error(e?.message || "Couldn't update that action.");
    }
  };

  const copyMinutes = async (meeting) => {
    try {
      await navigator.clipboard.writeText(meetingMinutesText(meeting, { alters, system: terms.System }));
      toast.success("Minutes copied");
    } catch {
      toast.error("Couldn't copy — your browser blocked it.");
    }
  };

  const goToStep = (i) => {
    setStepIdx(Math.max(0, Math.min(MEETING_STEPS.length - 1, i)));
    requestAnimationFrame(() => document.getElementById("meeting-top")?.scrollIntoView?.({ block: "start" }));
  };

  const saving = createMutation.isPending || updateMutation.isPending;
  const patch = (data) => setFormData((prev) => ({ ...prev, ...data }));
  const nextDate = nextMeetingDate(checkIns);
  const sortedMeetings = [...checkIns].sort((x, y) => (meetingDate(y)?.getTime() || 0) - (meetingDate(x)?.getTime() || 0));
  const monthGroups = [];
  for (const m of sortedMeetings) {
    const d = meetingDate(m);
    const key = d ? `${d.getFullYear()}-${d.getMonth()}` : "undated";
    const label = d ? d.toLocaleDateString("en-US", { month: "long", year: "numeric" }) : "Undated";
    let g = monthGroups[monthGroups.length - 1];
    if (!g || g.key !== key) { g = { key, label, items: [] }; monthGroups.push(g); }
    g.items.push(m);
  }
  const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return todayStr(d); };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      {view === "view" && viewMeeting && (
        <div>
          <div className="flex items-center justify-between mb-5">
            <Button variant="ghost" size="sm" onClick={() => setView("list")} aria-label="Back" title="Back">
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => copyMinutes(viewMeeting)} aria-label="Copy minutes" title="Copy minutes">
                <Copy className="w-4 h-4" /> <span className="hidden sm:inline">Copy minutes</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => handleEdit(viewMeeting)} aria-label="Edit" title="Edit">
                <Pencil className="w-4 h-4" />
              </Button>
            </div>
          </div>
          <div className="mb-5">
            <h1 className="font-display text-3xl font-semibold text-foreground">{(viewMeeting.title || "").trim() || `${terms.System} Meeting`}</h1>
            <p className="text-muted-foreground text-sm mt-1">
              {formatDate(meetingDate(viewMeeting), { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
            </p>
          </div>
          <MeetingMinutes
            meeting={viewMeeting}
            alters={alters}
            groups={groups}
            terms={terms}
            onToggleAction={(itemId, done) => toggleAction(viewMeeting.id, itemId, done)}
          />
        </div>
      )}

      {view === "list" ? (
        <div data-tour="meetings-list" className="max-w-2xl">
          <div className="mb-5">
            <h1 className="font-display text-3xl font-semibold text-foreground">{terms.System} Meeting</h1>
            <p className="text-muted-foreground text-sm mt-1">
              Check in, plan together, and follow through.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 mb-6">
            <Button data-tour="meetings-new" onClick={handleNewCheckIn} className="gap-2">
              <Plus className="w-4 h-4" />
              New Meeting
            </Button>
            {nextDate && (() => {
              const d = daysUntil(nextDate);
              return (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary">
                  <CalendarDays className="w-3.5 h-3.5" />
                  Next meeting {formatDateStr(nextDate, { weekday: "short", month: "short", day: "numeric" })}
                  {d != null && <span className="text-primary/70">· {d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`}</span>}
                </span>
              );
            })()}
          </div>

          <div className="mb-6">
            <FollowUps meetings={checkIns} alters={alters} onToggle={toggleAction} />
          </div>

          {checkIns.length === 0 ? (
            <Card className="bg-muted/30">
              <CardContent className="py-12 text-center space-y-2">
                <p className="text-foreground text-sm font-medium">No meetings yet</p>
                <p className="text-muted-foreground text-sm">A meeting can be as small as taking a breath together. Start one when you're ready.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              {monthGroups.map((g) => (
                <section key={g.key}>
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">{g.label}</h2>
                  <div className="grid gap-2.5">
                    {g.items.map((checkIn) => {
                      const d = meetingDate(checkIn);
                      const type = meetingType(checkIn.meeting_type);
                      const topics = normalizeTopics(checkIn.topics).filter((t) => t.title.trim() || t.notes.trim());
                      const actions = normalizeActions(checkIn.action_items).filter((a) => a.text.trim());
                      const doneCount = actions.filter((a) => a.done).length;
                      const present = new Set([
                        ...normalizeParticipants(checkIn.participants).map((pp) => pp.alter_id),
                        ...(Array.isArray(checkIn.step2_notice?.alters_present) ? checkIn.step2_notice.alters_present : []),
                      ]).size;
                      const headline = (checkIn.title || "").trim() || formatDate(d, { weekday: "short", month: "short", day: "numeric" });
                      return (
                        <Card key={checkIn.id} id={`item-${checkIn.id}`} className="hover:bg-card/80 transition-colors border-border/50">
                          <CardContent className="py-3.5 px-4 flex items-center justify-between gap-2">
                            <div className="flex-1 min-w-0 cursor-pointer" onClick={() => handleView(checkIn)}>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-medium text-foreground truncate">{headline}</p>
                                {type && checkIn.meeting_type !== "custom" && (
                                  <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[0.6875rem] font-medium">{type.label}</span>
                                )}
                              </div>
                              {(checkIn.title || "").trim() && d && (
                                <p className="text-xs text-muted-foreground mt-0.5">{formatDate(d, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</p>
                              )}
                              {(present > 0 || topics.length > 0 || actions.length > 0) && (
                                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                                  {present > 0 && <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" /> {present}</span>}
                                  {topics.length > 0 && <span className="inline-flex items-center gap-1"><ClipboardList className="w-3 h-3" /> {topics.length}</span>}
                                  {actions.length > 0 && (
                                    <span className={`inline-flex items-center gap-1 ${doneCount < actions.length ? "text-amber-700 dark:text-amber-400" : "text-green-600 dark:text-green-400"}`}>
                                      <ListChecks className="w-3 h-3" /> {doneCount}/{actions.length}
                                    </span>
                                  )}
                                </p>
                              )}
                              {checkIn.overall_notes && (
                                <p className="text-sm text-muted-foreground line-clamp-1 mt-1">{checkIn.overall_notes}</p>
                              )}
                            </div>
                            <RowMenu label="Meeting actions" items={[
                              { label: "Open", icon: Eye, onSelect: () => handleView(checkIn) },
                              { label: "Edit", icon: Pencil, onSelect: () => handleEdit(checkIn) },
                              { label: "Copy minutes", icon: Copy, onSelect: () => copyMinutes(checkIn) },
                              { label: "Delete", icon: Trash2, onSelect: () => handleDelete(checkIn.id), destructive: true },
                            ]} />
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
          <p className="text-muted-foreground/70 text-xs mt-8 italic">
            The check-in ritual is adapted from the 5 Minute System Check-In by Monika Ostroff, LICSW, CEDS-S / Healing My Parts
          </p>
        </div>
      ) : view === "create" ? (
        <div className="max-w-2xl" id="meeting-top">
          <div className="flex items-center justify-between gap-2 mb-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { clearMeetingDraft(); currentCheckIn ? setView("view") : setView("list"); }}
              className="gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={handleSave} disabled={saving}>
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save"}
            </Button>
          </div>

          <div className="mb-4">
            <h1 className="font-display text-3xl font-semibold text-foreground">
              {currentCheckIn ? "Edit Meeting" : `New ${terms.System} Meeting`}
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              Everything here is optional. Even just showing up counts.
            </p>
          </div>

          <MeetingStepper steps={MEETING_STEPS} current={stepIdx} onSelect={goToStep} />

          <div className="space-y-6">
            {stepIdx === 0 && (
              <>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">What kind of meeting?</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Meeting type">
                      {MEETING_TYPES.map((t) => {
                        const on = (formData.meeting_type || "checkin") === t.id;
                        return (
                          <button key={t.id} type="button" role="radio" aria-checked={on}
                            onClick={() => patch({ meeting_type: t.id })}
                            className={`rounded-xl border p-3 text-left transition-colors ${on ? "border-primary bg-primary/10" : "border-border hover:bg-muted/40"}`}>
                            <span className={`block text-sm font-semibold ${on ? "text-primary" : "text-foreground"}`}>{t.label}</span>
                            <span className="block text-xs text-muted-foreground mt-0.5 leading-snug">{t.blurb}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label htmlFor="meeting-title" className="text-xs uppercase tracking-wide text-muted-foreground">Name (optional)</label>
                        <input
                          id="meeting-title"
                          type="text"
                          value={formData.title || ""}
                          onChange={(e) => patch({ title: e.target.value })}
                          placeholder={`${terms.System} Meeting`}
                          className="mt-1 w-full px-3 py-2 border border-border rounded-md bg-background text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="meeting-date" className="text-xs uppercase tracking-wide text-muted-foreground">Date</label>
                        <input
                          id="meeting-date"
                          type="date"
                          value={formData.date || ""}
                          onChange={(e) => patch({ date: e.target.value })}
                          className="mt-1 w-full px-3 py-2 border border-border rounded-md bg-background text-sm"
                        />
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Led by (optional)</p>
                        <div className="mt-1">
                          <AlterSearchSelect
                            alters={alters}
                            value={formData.facilitator_alter_id || null}
                            onChange={(id) => patch({ facilitator_alter_id: id || null })}
                            terms={terms}
                            placeholder="No one in particular"
                            noneLabel="No one in particular"
                            buttonClassName="w-full"
                          />
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
                <FollowUps meetings={checkIns} excludeId={currentCheckIn?.id || null} alters={alters} onToggle={toggleAction} />
                <CheckInStep1 data={formData} onChange={patch} />
              </>
            )}

            {stepIdx === 1 && (
              /* "Notice who's near" participants render INSIDE Step 2 (passed as
                 children) so it's one section. Choosing who's near opens the
                 real Set Fronters modal (selectionMode); each participant is
                 the "currently fronting" per-alter panel. */
              <CheckInStep2 data={formData} onChange={patch} alters={alters} groups={groups}>
                <MeetingParticipantsSection
                  participants={formData.participants || []}
                  onChange={(participants) => patch({ participants })}
                  alters={alters}
                />
              </CheckInStep2>
            )}

            {stepIdx === 2 && (
              <>
                <CheckInStep3 data={formData} onChange={patch} alters={alters} />
                <CheckInStep4 data={formData} onChange={patch} alters={alters}>
                  {/* Open dialogue lives inside Invite Sharing. It renders the
                      REAL System Chat surface (ChatSurface) — same composer,
                      formatting toolbar, and live @mention / -signpost
                      autocomplete as the Chat page. By default history stays
                      on this meeting's record; the in-panel toggle can instead
                      route messages to a real System Chat channel. */}
                  <div data-tour="meetings-dialogue" className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, open_dialogue: !prev.open_dialogue }))}
                      className="w-full flex items-start gap-2.5 text-left"
                    >
                      <span className={`mt-0.5 flex-shrink-0 w-9 h-5 rounded-full transition-colors relative ${formData.open_dialogue ? "bg-primary" : "bg-muted-foreground/30"}`}>
                        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${formData.open_dialogue ? "left-[1.125rem]" : "left-0.5"}`} />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="text-sm font-medium text-foreground flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-primary" />
                          Open a dialogue space for this meeting
                        </span>
                        <span className="block text-xs text-muted-foreground leading-snug mt-0.5">
                          A back-and-forth between {terms.alters} using the full {terms.System} Chat composer. Keep it with this meeting, or save it to {an(terms.System)} Chat channel.
                        </span>
                      </span>
                    </button>
                    {formData.open_dialogue && (
                      <div className="-mx-6">
                        <MeetingDialogue
                          dialogue={formData.dialogue || []}
                          onChange={(dialogue) => setFormData((prev) => ({ ...prev, dialogue }))}
                          alters={alters}
                          storageMode={formData.dialogue_storage_mode || "meeting"}
                          storageChannelId={formData.dialogue_storage_channel_id || null}
                          onStorageChange={({ mode, channelId }) =>
                            setFormData((prev) => ({
                              ...prev,
                              dialogue_storage_mode: mode,
                              dialogue_storage_channel_id: channelId,
                            }))
                          }
                          onAddParticipants={(ids) => {
                            // Signposting an alter in a dialogue message auto-adds
                            // them to "notice who's near" (the participants list).
                            const existing = normalizeParticipants(formData.participants);
                            const have = new Set(existing.map((pp) => pp.alter_id));
                            const toAdd = ids.filter((id) => id && !have.has(id));
                            if (toAdd.length === 0) return;
                            const added = toAdd.map((id) => ({ alter_id: id, emotions: [], symptoms: [], note: "" }));
                            setFormData((prev) => ({
                              ...prev,
                              participants: [...normalizeParticipants(prev.participants), ...added],
                            }));
                          }}
                          defaultSpeakerId={(formData.participants || [])[0]?.alter_id || null}
                        />
                      </div>
                    )}
                  </div>
                </CheckInStep4>
              </>
            )}

            {stepIdx === 3 && (
              <>
                <MeetingTopics
                  topics={formData.topics}
                  onChange={(topics) => patch({ topics })}
                  type={formData.meeting_type || "checkin"}
                  alters={alters}
                />
                <MeetingActions
                  items={formData.action_items}
                  onChange={(action_items) => patch({ action_items })}
                  alters={alters}
                  terms={terms}
                />
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2"><CalendarDays className="w-5 h-5 text-primary" /> Next meeting</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <input
                      type="date"
                      value={formData.next_meeting_date || ""}
                      onChange={(e) => patch({ next_meeting_date: e.target.value })}
                      aria-label="Next meeting date"
                      className="w-full px-3 py-2 border border-border rounded-md bg-background text-sm"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[["Tomorrow", 1], ["In 3 days", 3], ["Next week", 7], ["In 2 weeks", 14]].map(([label, n]) => (
                        <button key={label} type="button" onClick={() => patch({ next_meeting_date: addDays(n) })}
                          className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:bg-muted/50">{label}</button>
                      ))}
                      {formData.next_meeting_date && (
                        <button type="button" onClick={() => patch({ next_meeting_date: "" })}
                          className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:bg-muted/50">Clear</button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </>
            )}

            {stepIdx === 4 && (
              <>
                <CheckInStep5 data={formData} onChange={patch} alters={alters} />
                {/* Review before saving */}
                <Card className="border-primary/25">
                  <CardHeader>
                    <CardTitle className="text-lg">Ready to wrap up</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1.5 text-sm">
                    {(() => {
                      const present = new Set([
                        ...normalizeParticipants(formData.participants).map((pp) => pp.alter_id),
                        ...(Array.isArray(formData.step2_notice?.alters_present) ? formData.step2_notice.alters_present : []),
                      ]).size;
                      const topics = normalizeTopics(formData.topics).filter((t) => t.title.trim() || t.notes.trim()).length;
                      const actions = normalizeActions(formData.action_items).filter((a) => a.text.trim()).length;
                      return (
                        <>
                          <p><strong>{present}</strong> <span className="text-muted-foreground">{present === 1 ? "person" : "people"} present</span></p>
                          <p><strong>{topics}</strong> <span className="text-muted-foreground">{topics === 1 ? "topic" : "topics"} discussed</span></p>
                          <p><strong>{actions}</strong> <span className="text-muted-foreground">{actions === 1 ? "decision or action" : "decisions and actions"}</span></p>
                          {formData.next_meeting_date && (
                            <p><span className="text-muted-foreground">Next meeting </span><strong>{formatDateStr(formData.next_meeting_date, { weekday: "short", month: "short", day: "numeric" })}</strong></p>
                          )}
                        </>
                      );
                    })()}
                  </CardContent>
                </Card>
              </>
            )}

            {/* Step navigation */}
            <div className="flex items-center justify-between gap-3 pt-2">
              {stepIdx > 0 ? (
                <Button type="button" variant="outline" className="gap-2" onClick={() => goToStep(stepIdx - 1)}>
                  <ArrowLeft className="w-4 h-4" /> Back
                </Button>
              ) : <span />}
              {stepIdx < MEETING_STEPS.length - 1 ? (
                <Button type="button" className="gap-2" onClick={() => goToStep(stepIdx + 1)}>
                  Next: {MEETING_STEPS[stepIdx + 1].label} <ArrowRight className="w-4 h-4" />
                </Button>
              ) : (
                <Button onClick={handleSave} className="gap-2" disabled={saving}>
                  <Save className="w-4 h-4" />
                  {saving ? "Saving..." : "Save Meeting"}
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : null}
      <MedicalDisclaimerFooter className="mt-6" />
    </motion.div>
  );
}
