import { supabase } from "@/infrastructure/database/supabase.js";
import type { Cursor } from "@/types/conversations.js";
import type { Enums } from "@/database.types.js";

async function findConversationById(id: string) {
  const query = supabase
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

async function getConversationMessages(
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

async function getRecentMessages(conversationId: string, limit: number) {
  const { data, error } = await supabase
    .from("messages")
    .select("id, role, content, created_at")
    .eq("conversation_id", conversationId)
    .neq("content", "")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  return data ?? [];
}

async function createMessage(
  conversationId: string,
  role: Enums<"role">,
  content: string,
  status: Enums<"status"> = "completed",
) {
  const { data, error } = await supabase
    .from("messages")
    .insert({
      conversation_id: conversationId,
      role,
      content,
      status,
      updated_at: new Date().toISOString(),
    })
    .select("id, conversation_id, role, content, status, created_at")
    .single();

  if (error) {
    throw error;
  }

  return data;
}

async function updateMessage(
  messageId: string,
  content: string,
  status?: Enums<"status">,
) {
  const { data, error } = await supabase
    .from("messages")
    .update({
      content,
      ...(status === undefined ? {} : { status }),
      updated_at: new Date().toISOString(),
    })
    .eq("id", messageId)
    .select("id, conversation_id, role, content, status, created_at, updated_at")
    .single();

  if (error) {
    throw error;
  }

  return data;
}

export const messageRepository = {
  findConversationById,
  getConversationMessages,
  getRecentMessages,
  createMessage,
  updateMessage,
};
