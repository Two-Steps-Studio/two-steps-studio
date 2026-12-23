import type { Locale } from "@/lib/i18n";

/**
 * What a plugin does and how its window looks, by slug. The releases repo
 * only has files and changelogs; a plugin missing here is still listed.
 */
export const PLUGIN_INFO: Record<string, { image: string; width: number; height: number; about: Record<Locale, string> } | undefined> = {
  cineview: {
    image: "/plugins/cineview.webp",
    width: 1800,
    height: 1218,
    about: {
      pl: "Sprawdź, jak Twój miks zabrzmi w kinie, klubie, na hali, w samochodzie, z telewizora, telefonu, laptopa i słuchawek dousznych. Bez wychodzenia ze studia.",
      en: "Hear your mix the way it will sound in a cinema, a club, an arena, a car, on a TV, a phone, a laptop and on earbuds. Without leaving the studio.",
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
  },
};
