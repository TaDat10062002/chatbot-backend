import { supabase } from "@/infrastructure/database/supabase.js";
import { Cursor } from "@/types/conversations.js";

async function findAll(limit: number, cursor?: Cursor | null, search?: string) {
  let query = supabase
    .from("conversations")
    .select("*")
    .order("updated_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);

  if (search?.trim()) {
    query = query.ilike("title", `%${search}%`);
  }

  // tránh mất record khi updated_at timestampz trùng
  if (cursor) {
    query.or(
      `updated_at.lt.${cursor.updated_at},and(updated_at.eq.${cursor.updated_at},id.lt.${cursor.id})`,
    );
  }

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  return data ?? [];
}

async function findById(id: string) {
  let query = supabase
    .from("conversations")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  return data;
}

async function getConversationMessage(
  conversationId: string,
  limit: number,
  cursor?: Cursor | null,
) {
  let query = supabase
    .from("messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);

  // tránh mất record khi created_at timestampz trùng
  if (cursor) {
    query.or(
      `created_at.lt.${cursor.created_at}, and(created_at.eq.${cursor.created_at}, id.lt.${cursor.id})`,
    );
  }

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  return data ?? [];
}

async function deleteConversation(conversationId: string) {
  let query = supabase.from("conversations").delete().eq("id", conversationId);

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  return data;
}

async function createConversation(message: string) {
  let query = supabase
    .from("conversations")
    .insert({ title: message })
    .select("id, title")
    .single();

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  return data;
}

export const conversationRepository = {
  findAll,
  findById,
  getConversationMessage,
  deleteConversation,
  createConversation,
};
