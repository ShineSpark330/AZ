// System Meeting model (v0.372.0).
//
// A meeting is still a SystemCheckIn record with the five ritual steps
// (step1_arrive … step5_closing), `participants` and `dialogue`. This adds the
// parts a well-run meeting has — all optional, all stored on the same record,
// so older meetings open exactly as before:
//
//   meeting_type       "checkin" | "planning" | "repair" | "custom"
//   title              short name for the meeting
//   facilitator_alter_id   who held the meeting
//   topics[]           { id, title, notes, outcome: "open" | "decided" | "parked" }
//   action_items[]     { id, text, owner_alter_id, due: "YYYY-MM-DD", done }
//   next_meeting_date  "YYYY-MM-DD"
//
// Open action items carry forward: the next meeting lists everything still
// undone from earlier meetings so nothing agreed is forgotten.

export const MEETING_TYPES = [
  {
    id: "checkin",
    label: "Check-in",
    blurb: "A short, gentle moment to connect.",
    prompts: [],
  },
  {
    id: "planning",
    label: "Planning",
    blurb: "Look ahead: needs, plans and who does what.",
    prompts: [
      "How are we doing right now?",
      "What do we need this week?",
      "Appointments and deadlines coming up",
      "Who needs support, and from whom?",
      "Agreements or boundaries to review",
      "Something good to build on",
    ],
  },
  {
    id: "repair",
    label: "Support & repair",
    blurb: "Work through something hard, together.",
    prompts: [
      "What happened?",
      "What does each part need right now?",
      "What can we all agree on?",
      "What would help next time?",
    ],
  },
  {
    id: "custom",
    label: "Open",
    blurb: "Your own agenda, your own way.",
    prompts: [],
  },
];

export const TOPIC_OUTCOMES = [
  { id: "open", label: "To discuss" },
  { id: "decided", label: "Decided" },
  { id: "parked", label: "Parked" },
];

export function meetingType(id) {
  return MEETING_TYPES.find((t) => t.id === id) || null;
}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function todayStr(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function parseLocalDate(s) {
  if (typeof s !== "string" || !DATE_RE.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

// Older / preview records only have created_date, so fall back to it.
export function meetingDate(m) {
  const own = parseLocalDate(m?.date);
  if (own) return own;
  if (m?.created_date) {
    const dt = new Date(m.created_date);
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return null;
}

export function formatDate(dt, opts = { weekday: "short", month: "short", day: "numeric", year: "numeric" }) {
  if (!dt) return "Undated";
  return dt.toLocaleDateString("en-US", opts);
}

export function formatDateStr(s, opts) {
  return formatDate(parseLocalDate(s), opts);
}

export function normalizeTopics(v) {
  if (!Array.isArray(v)) return [];
  return v
    .filter((t) => t && typeof t === "object")
    .map((t) => ({
      id: t.id || newId(),
      title: typeof t.title === "string" ? t.title : "",
      notes: typeof t.notes === "string" ? t.notes : "",
      outcome: TOPIC_OUTCOMES.some((o) => o.id === t.outcome) ? t.outcome : "open",
    }));
}

export function normalizeActions(v) {
  if (!Array.isArray(v)) return [];
  return v
    .filter((a) => a && typeof a === "object")
    .map((a) => ({
      id: a.id || newId(),
      text: typeof a.text === "string" ? a.text : "",
      owner_alter_id: a.owner_alter_id || null,
      due: typeof a.due === "string" && DATE_RE.test(a.due) ? a.due : "",
      done: a.done === true,
    }));
}

// Whole days from today to a YYYY-MM-DD date (negative = in the past).
export function daysUntil(dateStr, now = new Date()) {
  const target = parseLocalDate(dateStr);
  if (!target) return null;
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target.getTime() - a) / 86400000);
}

// "overdue" | "today" | "soon" (within 3 days) | "later" | "none"
export function dueStatus(item, now = new Date()) {
  if (!item || item.done || !item.due) return "none";
  const d = daysUntil(item.due, now);
  if (d == null) return "none";
  if (d < 0) return "overdue";
  if (d === 0) return "today";
  if (d <= 3) return "soon";
  return "later";
}

export function dueLabel(item, now = new Date()) {
  const d = item?.due ? daysUntil(item.due, now) : null;
  if (d == null) return "";
  if (d < -1) return `${-d} days overdue`;
  if (d === -1) return "Due yesterday";
  if (d === 0) return "Due today";
  if (d === 1) return "Due tomorrow";
  if (d <= 6) return `Due in ${d} days`;
  return `Due ${formatDateStr(item.due, { month: "short", day: "numeric" })}`;
}

// Everything still undone, from every meeting (optionally leaving one out),
// most urgent first: overdue, then by due date, then undated by meeting date.
export function openActionItems(meetings, excludeId = null) {
  const out = [];
  for (const m of Array.isArray(meetings) ? meetings : []) {
    if (!m || m.id === excludeId) continue;
    const when = meetingDate(m);
    for (const item of normalizeActions(m.action_items)) {
      if (item.done || !item.text.trim()) continue;
      out.push({ meetingId: m.id, meetingTitle: m.title || "", meetingDate: when, item });
    }
  }
  const rank = (e) => (e.item.due ? 0 : 1);
  out.sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (a.item.due && b.item.due && a.item.due !== b.item.due) return a.item.due < b.item.due ? -1 : 1;
    return (b.meetingDate?.getTime() || 0) - (a.meetingDate?.getTime() || 0);
  });
  return out;
}

// The soonest upcoming "next meeting" date across all meetings, if any.
export function nextMeetingDate(meetings, now = new Date()) {
  let best = null;
  for (const m of Array.isArray(meetings) ? meetings : []) {
    const s = m?.next_meeting_date;
    if (typeof s !== "string" || !DATE_RE.test(s)) continue;
    const d = daysUntil(s, now);
    if (d == null || d < 0) continue;
    if (!best || s < best) best = s;
  }
  return best;
}

const plain = (v) => (typeof v === "string" ? v.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() : "");

// Plain-text minutes, for copying or sharing.
export function meetingMinutesText(meeting, { alters = [], system = "System" } = {}) {
  if (!meeting) return "";
  const nameOf = (id) => alters.find((a) => a.id === id)?.name || "";
  const lines = [];
  const type = meetingType(meeting.meeting_type);
  const title = plain(meeting.title) || `${system} Meeting`;
  lines.push(title);
  lines.push([formatDate(meetingDate(meeting), { weekday: "long", month: "long", day: "numeric", year: "numeric" }), type ? type.label : ""].filter(Boolean).join(" · "));
  const fac = nameOf(meeting.facilitator_alter_id);
  if (fac) lines.push(`Facilitator: ${fac}`);

  const participantIds = Array.isArray(meeting.participants) ? meeting.participants.map((p) => p?.alter_id).filter(Boolean) : [];
  const legacy = Array.isArray(meeting.step2_notice?.alters_present) ? meeting.step2_notice.alters_present : [];
  const present = [...new Set([...participantIds, ...legacy])].map(nameOf).filter(Boolean);
  if (present.length) lines.push(`Present: ${present.join(", ")}`);

  const topics = normalizeTopics(meeting.topics).filter((t) => t.title.trim() || t.notes.trim());
  if (topics.length) {
    lines.push("", "TOPICS");
    for (const t of topics) {
      const o = TOPIC_OUTCOMES.find((x) => x.id === t.outcome);
      lines.push(`- ${plain(t.title) || "(untitled)"}${o && t.outcome !== "open" ? ` [${o.label}]` : ""}`);
      const n = plain(t.notes);
      if (n) lines.push(`  ${n}`);
    }
  }

  const actions = normalizeActions(meeting.action_items).filter((a) => a.text.trim());
  if (actions.length) {
    lines.push("", "DECISIONS & ACTIONS");
    for (const a of actions) {
      const owner = nameOf(a.owner_alter_id);
      const bits = [owner && `owner: ${owner}`, a.due && `due ${formatDateStr(a.due, { month: "short", day: "numeric" })}`].filter(Boolean);
      lines.push(`[${a.done ? "x" : " "}] ${plain(a.text)}${bits.length ? ` (${bits.join(", ")})` : ""}`);
    }
  }

  const feelings = Array.isArray(meeting.step2_notice?.feelings) ? meeting.step2_notice.feelings.join(", ") : plain(meeting.step2_notice?.feelings);
  const round = [];
  if (feelings) round.push(`Feelings: ${feelings}`);
  for (const p of Array.isArray(meeting.participants) ? meeting.participants : []) {
    const emos = Array.isArray(p?.emotions) ? p.emotions.join(", ") : "";
    const note = plain(p?.note);
    if (!emos && !note) continue;
    round.push(`${nameOf(p.alter_id) || "Someone"}: ${[emos, note].filter(Boolean).join(" — ")}`);
  }
  if (round.length) lines.push("", "CHECK-IN ROUND", ...round);

  const steps = [["step1_arrive", "Arrive"], ["step3_greet", "Greet"], ["step4_share", "Share"], ["step5_closing", "Closing"]];
  const notes = steps.map(([k, label]) => [label, plain(meeting[k]?.notes)]).filter(([, t]) => t);
  if (notes.length) {
    lines.push("", "NOTES");
    for (const [label, t] of notes) lines.push(`${label}: ${t}`);
  }

  if (meeting.next_meeting_date && DATE_RE.test(meeting.next_meeting_date)) {
    lines.push("", `Next meeting: ${formatDateStr(meeting.next_meeting_date, { weekday: "long", month: "long", day: "numeric" })}`);
  }
  return lines.join("\n");
}
