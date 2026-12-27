// A contact's profile page. Since v0.291.0 the page is a widget board
// (ContactSections.jsx + src/v2/profileWidgets.jsx on the home-screen
// canvas): one page per tab, every section a widget. The record's own
// fields are still edited in ContactEditModal (the pencil).
import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, Pencil, IdCard, Info, Link2, Shield, FileText, SlidersHorizontal, Sparkles } from "lucide-react";
import ContactEditModal from "@/components/contacts/ContactEditModal";
import ProfileBoardCanvas, { useProfilePageState, openProfileLayoutEditor } from "@/components/profile/ProfileBoardCanvas";
import { CONTACT_PROFILE_PAGES, NEW_CONTACT_PROFILE_PAGES, profilePageId, usesNewProfile, layoutSuffixFor } from "@/lib/profileBoard";
import NewProfileOffer from "@/components/alters/NewProfileOffer";
import { contactDisplayName } from "@/lib/contacts";
import { isPluralContact, memberCount, pluralSystemOf } from "@/lib/pluralContact";
import { useResolvedAvatarUrl } from "@/hooks/useResolvedAvatarUrl";

import { pictureStyle } from "@/lib/imageFraming";
const PAGE_ICONS = {
  [profilePageId("about")]: Info,
  [profilePageId("relationships")]: Link2,
  [profilePageId("boundaries")]: Shield,
  [profilePageId("notes")]: FileText,
  [profilePageId("options")]: SlidersHorizontal,
};

export default function ContactProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const queryClient = useQueryClient();
  // Which profile the contact shows (v0.308.0) is read off the cached
  // contacts list, so the pages are right on the first render.
  const [onNewLayout, setOnNewLayout] = useState(() => usesNewProfile((queryClient.getQueryData(["contacts"]) || []).find((c) => c.id === id)));
  const page = useProfilePageState(onNewLayout ? NEW_CONTACT_PROFILE_PAGES : CONTACT_PROFILE_PAGES);
  const { data: alters = [] } = useQuery({ queryKey: ["alters"], queryFn: () => base44.entities.Alter.list() });
  const { data: contacts = [], isLoading } = useQuery({ queryKey: ["contacts"], queryFn: () => base44.entities.Contact.list() });
  const contact = contacts.find((c) => c.id === id) || null;
  const contactOnNew = usesNewProfile(contact);
  useEffect(() => { if (contact) setOnNewLayout(contactOnNew); }, [contact?.id, contactOnNew]);
  const avatar = useResolvedAvatarUrl(contact?.avatar_url);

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
  const initial = name.trim()[0]?.toUpperCase() || "?";
  const markPlural = async () => {
    try {
      await base44.entities.Contact.update(contact.id, { is_plural: true });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      navigate(`/contacts/${contact.id}/system`);
    } catch (e) {
      toast.error(e?.message || "Couldn't save that.");
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-1 pb-12">
      <div className="flex items-center justify-between pt-1 mb-3">
        <button type="button" onClick={() => navigate("/contacts")} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" /> Contacts
        </button>
        {!page.layoutEditing && (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-9 gap-1.5" onClick={() => setEditOpen(true)} title="Everything about this person"><IdCard className="w-3.5 h-3.5" /> Info</Button>
            <Button
              data-tour="contact-profile-layout-btn"
              variant="outline" size="sm" className="h-9 px-2.5 gap-1.5"
              onClick={openProfileLayoutEditor}
              title="Edit page — move, resize and add widgets, and change what's shown">
              <Pencil className="w-3.5 h-3.5" /> Edit page
            </Button>
          </div>
        )}
      </div>

      {/* Off the About page, the person's name stays in view. */}
      {!page.onFirstPage && (
        <div className="flex items-center gap-2.5 mb-3">
          <span className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center text-base text-white flex-shrink-0" style={{ backgroundColor: contact.color || "#8b5cf6" }}>
            {avatar ? <img src={avatar} alt="" className="w-full h-full object-cover" style={pictureStyle(contact, contact.avatar_url)} /> : initial}
          </span>
          <span className="text-lg font-semibold truncate">{name}</span>
        </div>
      )}

      {/* A plural contact gets their own page for the members of their system. */}
      {page.onFirstPage && !page.layoutEditing && (
        isPluralContact(contact) ? (
          <button type="button" onClick={() => navigate(`/contacts/${contact.id}/system`)}
            className="w-full mb-3 flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-3 text-left hover:bg-primary/10 transition-colors">
            <span className="w-10 h-10 rounded-full bg-primary/15 text-primary flex items-center justify-center flex-shrink-0"><Sparkles className="w-5 h-5" /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold truncate">{pluralSystemOf(contact).name.trim() || `${name}'s system`}</span>
              <span className="block text-xs text-muted-foreground">
                {memberCount(contact) === 0 ? "Add the members you know about" : `${memberCount(contact)} ${memberCount(contact) === 1 ? "member" : "members"}`}
              </span>
            </span>
            <ArrowRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          </button>
        ) : (
          <button type="button" onClick={markPlural}
            className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted/40">
            <Sparkles className="w-3.5 h-3.5" /> This person is plural — set up their system
          </button>
        )
      )}

      {page.onFirstPage && !page.layoutEditing && <NewProfileOffer ownerType="contact" record={contact} />}
      {/* One render behind a switch, the pages and the layout would
          disagree — wait for the page list to follow the record. */}
      {onNewLayout === contactOnNew && (
        <ProfileBoardCanvas key={contactOnNew ? "v2" : "classic"} ownerType="contact" record={contact} pageIcons={PAGE_ICONS} page={page}
          tourId="contact-profile-tabs" api={{ alters }} layoutSuffix={layoutSuffixFor(contact, "contact")} />
      )}

      <ContactEditModal open={editOpen} onClose={() => setEditOpen(false)} contact={contact} />
    </div>
  );
}
