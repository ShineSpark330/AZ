// A plural contact's own system (v0.373.0).
//
// A Contact can be marked as plural (`is_plural: true`). That opens a page just
// for them — "Their system" — where YOU write down who lives in their system,
// by hand: their members, pronouns, roles, how to talk to them and who is around
// right now. It is a private note-keeping space on this device, like a
// profile folder for one person. Nothing is shared, linked or synced, and
// their members are not Alters in your own system.
//
// Stored on the Contact record itself (so backups and restores carry it):
//   is_plural: boolean
//   plural_system: { name, description, members: Member[] }
//   Member: { id, name, pronouns, role, color, description, notes,
//             here_now, pinned, created }

export const MEMBER_ROLE_SUGGESTIONS = ["Host", "Protector", "Caretaker", "Little", "Gatekeeper", "Helper", "Unsure"];

export const MEMBER_COLORS = ["#8b5cf6", "#ec4899", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#64748b"];

export const newMemberId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const isPluralContact = (c) => c?.is_plural === true;

const str = (v) => (typeof v === "string" ? v : "");

export function normalizeMembers(v) {
  if (!Array.isArray(v)) return [];
  return v
    .filter((m) => m && typeof m === "object")
    .map((m, i) => ({
      id: m.id || newMemberId(),
      name: str(m.name),
      pronouns: str(m.pronouns),
      role: str(m.role),
      color: str(m.color) || MEMBER_COLORS[i % MEMBER_COLORS.length],
      description: str(m.description),
      notes: str(m.notes),
      here_now: m.here_now === true,
      pinned: m.pinned === true,
      created: str(m.created),
    }));
}

export function pluralSystemOf(contact) {
  const s = contact?.plural_system && typeof contact.plural_system === "object" ? contact.plural_system : {};
  return {
    name: str(s.name),
    description: str(s.description),
    members: normalizeMembers(s.members),
  };
}

export const memberCount = (contact) => pluralSystemOf(contact).members.filter((m) => m.name.trim()).length;

// Here now first, then pinned, then A–Z.
export function sortMembers(members) {
  return [...members].sort((a, b) => {
    if (a.here_now !== b.here_now) return a.here_now ? -1 : 1;
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
}

// "Mira, Jo\nSam" → ["Mira", "Jo", "Sam"] (trimmed, no blanks, no repeats).
export function parseNames(text) {
  const seen = new Set();
  const out = [];
  for (const raw of str(text).split(/[\n,;]+/)) {
    const name = raw.trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

// Does a search text match the contact's members (used by the Contacts list)?
export function memberSearchText(contact) {
  const s = pluralSystemOf(contact);
  return [s.name, ...s.members.flatMap((m) => [m.name, m.pronouns, m.role])].filter(Boolean).join(" ");
}
