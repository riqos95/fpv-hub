import type { DbClient } from "./profiles";

export type ChatMessage = { id: number; sender_id: string; body: string; created_at: string };
export type Conversation = {
  peer_id: string;
  username: string;
  display_name: string | null;
  avatar_path: string | null;
  last_body: string;
  last_mine: boolean;
  last_at: string;
  unread: number;
};

export const MESSAGES_PAGE = 50;

export async function listConversations(db: DbClient): Promise<Conversation[]> {
  const { data, error } = await db.rpc("my_conversations");
  if (error) throw error;
  return (data ?? []) as Conversation[];
}

/** Wiadomości rozmowy od najstarszej; `before` = id, przed którym szukamy starszych. RLS: tylko własne rozmowy. */
export async function listMessages(db: DbClient, me: string, peer: string, before?: number): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  let q = db
    .from("messages")
    .select("id, sender_id, body, created_at")
    .or(`and(sender_id.eq.${me},recipient_id.eq.${peer}),and(sender_id.eq.${peer},recipient_id.eq.${me})`)
    .order("id", { ascending: false })
    .limit(MESSAGES_PAGE + 1);
  if (before) q = q.lt("id", before);
  const { data, error } = await q;
  if (error) throw error;
  const rows = data ?? [];
  return { messages: rows.slice(0, MESSAGES_PAGE).reverse(), hasMore: rows.length > MESSAGES_PAGE };
}

export async function countUnreadMessages(db: DbClient): Promise<number> {
  const { data, error } = await db.rpc("unread_message_count");
  if (error) throw error;
  return data ?? 0;
}
