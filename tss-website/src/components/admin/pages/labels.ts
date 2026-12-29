import type { Island, ProjectStatus, ProjectVisibility } from "@/lib/projects";

export const ISLAND_LABEL: Record<Island, string> = { studio: "Studio", games: "Games", records: "Records", dev: "Dev", films: "Films" };
export const STATUS_LABEL: Record<ProjectStatus, string> = { concept: "Pomysł", development: "W produkcji", released: "Wydane", archived: "Archiwum" };
export const VISIBILITY_LABEL: Record<ProjectVisibility, string> = { public: "Na stronie", unlisted: "Tylko przez link", private: "Ukryta" };
