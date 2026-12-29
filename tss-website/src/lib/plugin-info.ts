import type { Locale } from "@/lib/i18n";

export interface PluginFeature {
  title: string;
  text: string;
}

/**
 * What a plugin does and how its window looks, by slug. The releases repo
 * only has files and changelogs. The facts come from each plugin's README there; a plugin missing here is still listed.
 */
export const PLUGIN_INFO: Record<string, { image: string; width: number; height: number; about: Record<Locale, string>; does: Record<Locale, PluginFeature[]>; use: Record<Locale, string> } | undefined> = {
  cineview: {
    image: "/plugins/cineview.webp",
    width: 1800,
    height: 1218,
    about: {
      pl: "Sprawdź, jak Twój miks zabrzmi w kinie, klubie, na hali, w samochodzie, z telewizora, telefonu, laptopa i słuchawek dousznych. Bez wychodzenia ze studia.",
      en: "Hear your mix the way it will sound in a cinema, a club, an arena, a car, on a TV, a phone, a laptop and on earbuds. Without leaving the studio.",
    },
    does: {
      pl: [
        { title: "Osiem miejsc", text: "Kino, klub, hala, samochód, telewizor, telefon, laptop i słuchawki douszne. Każde ma własne głośniki i własny pogłos." },
        { title: "Odległość od głośników", text: "Przeciągnij kropkę na planie pomieszczenia i posłuchaj miksu z pierwszego rzędu albo z końca sali." },
        { title: "Równa głośność", text: "Wszystkie miejsca grają tak samo głośno, więc porównujesz brzmienie. Przełącznik Original wraca do Twojego miksu." },
        { title: "Monitory albo słuchawki", text: "Wybierz, na czym słuchasz, a przestrzeń dopasuje się do sprzętu." },
      ],
      en: [
        { title: "Eight places", text: "A cinema, a club, an arena, a car, a TV, a phone, a laptop and earbuds. Each has its own speakers and its own reverb." },
        { title: "Distance from the speakers", text: "Drag the dot on the floor plan and hear the mix from the front row or the back of the hall." },
        { title: "Matched loudness", text: "Every place plays equally loud, so you compare the sound. The Original switch takes you back to your mix." },
        { title: "Monitors or headphones", text: "Choose what you listen on and the space adapts to it." },
      ],
    },
    use: {
      pl: "Wstaw CineView na końcu szyny master i wyłącz przed eksportem utworu.",
      en: "Put CineView last on the master bus and turn it off before you export.",
    },
  },
  voiceshift: {
    image: "/plugins/voiceshift.webp",
    width: 1360,
    height: 920,
    about: {
      pl: "Zmienia wysokość i barwę głosu, a głos dalej brzmi naturalnie, także o oktawę w górę i w dół.",
      en: "Changes the pitch and tone of a voice while keeping it natural, even a full octave up or down.",
    },
    does: {
      pl: [
        { title: "Dwie oktawy w każdą stronę", text: "Od -24 do +24 półtonów. Suwak przeskakuje co półton, a z klawiszem Ctrl idzie płynnie." },
        { title: "Barwa osobno", text: "Formant zmienia charakter głosu bez zmiany wysokości, a Formant Correction pilnuje, żeby głos dalej brzmiał naturalnie." },
        { title: "Głos albo muzyka", text: "Tryb Voice jest do pojedynczego głosu, Music do chórków, instrumentów i całych miksów." },
        { title: "14 presetów", text: "Oktawa w górę i w dół, głos niższy i jaśniejszy, harmonie, Chipmunk i Monster." },
      ],
      en: [
        { title: "Two octaves each way", text: "From -24 to +24 semitones. The slider snaps to semitones, and holding Ctrl moves it smoothly." },
        { title: "Tone on its own", text: "Formant changes the character of a voice without changing its pitch, and Formant Correction keeps it sounding natural." },
        { title: "Voice or music", text: "Voice mode is for a single voice, Music for choirs, instruments and whole mixes." },
        { title: "14 presets", text: "An octave up and down, deeper and brighter voices, harmonies, Chipmunk and Monster." },
      ],
    },
    use: {
      pl: "Wstaw VoiceShift na ścieżkę z wokalem, przed pogłosem i delayem.",
      en: "Insert VoiceShift on the vocal track, before reverb and delay.",
    },
  },
};

/** Site search: plugins with the term in their name or in what they do, in either language. */
export function matchPlugins<T extends { slug: string; name: string }>(plugins: T[], term: string): T[] {
  const wanted = term.toLowerCase();
  return plugins.filter((p) => {
    const info = PLUGIN_INFO[p.slug];
    return [p.name, info?.about.pl, info?.about.en].some((text) => text?.toLowerCase().includes(wanted));
  });
}
