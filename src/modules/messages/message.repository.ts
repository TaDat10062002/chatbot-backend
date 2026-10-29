import { supabase } from "@/infrastructure/database/supabase.js";
import type { Cursor } from "@/types/conversations.js";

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

async function createMessage(message: string) {
  let query = supabase.from("messages").insert({ 
    role: "user",
    content: message,
    

});
}

export const messageRepository = {
  findConversationById,
  getConversationMessages,
  createMessage,
};
