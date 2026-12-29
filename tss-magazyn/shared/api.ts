// The JSON the server sends and the page reads.
import type { Kind, License } from "./catalog.ts";

/** What the uploader's browser measured; every field is optional. */
export interface FileInfo {
  seconds?: number;
  sampleRate?: number;
  channels?: number;
  /** Loudness over time, 0-100, for the waveform. */
  peaks?: number[];
  width?: number;
  height?: number;
  triangles?: number;
  materials?: number;
  animations?: number;
}

export interface Me {
  id: string;
  name: string;
  avatar: string | null;
  /** ADMIN and OWNER of the studio: may delete anything. */
  staff: boolean;
}
export interface Team { slug: string; name: string }

export interface AssetCard {
  id: string;
  kind: Kind;
  title: string;
  author: string;
  license: License;
  ai: boolean;
  team: string | null;
  tags: string[];
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  createdBy: string;
  file: { id: string; n: number; name: string; ext: string; size: number; thumb: boolean; info: FileInfo };
}
export interface AssetVersion {
  id: string; n: number; name: string; ext: string; size: number; thumb: boolean; info: FileInfo;
  note: string; by: string; at: string;
}
export interface AssetDetail extends AssetCard {
  description: string;
  sourceUrl: string;
  licenseNote: string;
  canDelete: boolean;
  versions: AssetVersion[];
  collections: { id: string; name: string }[];
  history: { action: string; by: string; at: string }[];
}
export interface AssetPage {
  items: AssetCard[];
  total: number;
  /** Per kind and per tag, for the current search. */
  kinds: Partial<Record<Kind, number>>;
  tags: { tag: string; count: number }[];
}
export interface Collection {
  id: string; name: string; description: string; count: number; size: number;
  canDelete: boolean;
}
/** Can this collection go into something we publish? */
export interface CollectionReport {
  blocked: { id: string; title: string; license: License }[];
  missing: { id: string; title: string; what: string }[];
  ai: number;
  credits: string;
}
export interface Session {
  me: Me;
  teams: Team[];
  collections: Collection[];
  maxFile: number;
  used: number;
  free: number;
}
export interface UploadState { id: string; received: number; size: number }
export interface UploadDone { sha256: string; duplicate: { id: string; title: string; deleted: boolean } | null }

/** One request carries at most this much: Cloudflare Free stops at 100 MB. */
export const CHUNK = 32 * 1024 * 1024;
