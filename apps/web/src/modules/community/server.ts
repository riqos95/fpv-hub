import "server-only";
import { type DbClient, getViewerPostState } from "@fpv/db";
import type { Viewer } from "./post-card";

/** Stan zalogowanego użytkownika (reakcje, zapisane) dla listy postów. */
export async function loadViewer(db: DbClient, userId: string | null, postIds: string[]): Promise<Viewer> {
  if (!userId) return { userId: null, reactions: {}, saved: [] };
  const state = await getViewerPostState(db, userId, postIds);
  return { userId, reactions: state.reactions, saved: [...state.bookmarks] };
}
