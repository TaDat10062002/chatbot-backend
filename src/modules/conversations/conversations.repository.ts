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

async function deleteConversation(conversationId: string) {
  let query = supabase.from("conversations").delete().eq("id", conversationId);

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  return data;
}

async function updateConversation(conversationId: string, title: string) {
  const { data, error } = await supabase
    .from("conversations")
    .update({ title })
    .eq("id", conversationId)
    .select("id, title")
    .single();

  if (error) {
    throw error;
  }

  return data;
}

async function touchConversation(conversationId: string) {
  const { error } = await supabase
    .from("conversations")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", conversationId);

  if (error) {
    throw error;
  }
}

async function createConversation(message: string) {
  let query = supabase
    .from("conversations")
    .insert({ title: message, updated_at: new Date().toISOString() })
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
  deleteConversation,
  updateConversation,
  touchConversation,
  createConversation,
};
