// Plays a Song widget's track outside the widget pages — silently, with no
// popup (the widget itself is where you control it). Which song: the automatic
// one from the widget page opened last, else the one set to play on every page. Yields to any page that has a song of its own, and (via
// the shared one-sound-at-a-time rule) to chat videos / audio, then picks back
// up once those stop.
import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import ProfileSongPlayer from "@/components/alters/ProfileSongPlayer";
import { pickPrimarySystemSettings } from "@/lib/systemSettingsSingleton";
import { resolveImageUrl } from "@/lib/imageUrlResolver";
import { collectSongWidgets, preloadSongElement, findAppWideSong, pageSongCount, subscribePageSongs, subscribeLastAutoSong, getContinuingSong, subscribeContinuingSong, songAutomatic } from "@/lib/songPresence";

export default function GlobalSongHost() {
  const { data: settingsList = [] } = useQuery({
    queryKey: ["systemSettings"],
    queryFn: () => base44.entities.SystemSettings.list(),
  });
  const [pageSongs, setPageSongs] = useState(pageSongCount());
  const [, bump] = useState(0);
  useEffect(() => subscribePageSongs(setPageSongs), []);
  useEffect(() => subscribeLastAutoSong(() => bump((n) => n + 1)), []);
  // A song picked by hand on a widget page carries on while you move around the app.
  useEffect(() => subscribeContinuingSong(() => bump((n) => n + 1)), []);
  // Warm-up: read the Song widgets' audio files off the device a few seconds
  // after the app opens (once each, when the phone is idle), so pressing play
  // later doesn't wait on the file being read from storage first — that wait
  // was the "delay to start" on slower phones.
  const settingsRow = pickPrimarySystemSettings(settingsList);
  const warmSongs = collectSongWidgets(settingsRow);
  const warmKey = warmSongs.map((x) => x.ref).sort().join("|");
  // The first song that starts on its own gets its audio prepared too.
  const warmAuto = warmSongs.find((x) => songAutomatic(x))?.ref || "";
  useEffect(() => {
    if (!warmKey) return undefined;
    const refs = warmKey.split("|");
    let cancelled = false;
    const run = async () => {
      for (const ref of refs) {
        if (cancelled) return;
        let url = null;
        try { url = await resolveImageUrl(ref); } catch { /* it will retry when played */ }
        if (url && ref === warmAuto && !cancelled) preloadSongElement(ref, url);
        await new Promise((r) => setTimeout(r, 250));
      }
    };
    const t = setTimeout(() => { if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 3000 }); else run(); }, 1500);
    return () => { cancelled = true; clearTimeout(t); };
  }, [warmKey, warmAuto]);
  const song = findAppWideSong(settingsRow) || getContinuingSong();
  if (!song || pageSongs > 0) return null;
  return <ProfileSongPlayer everywhere song={song} />;
}
