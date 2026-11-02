import { supabase } from "@/infrastructure/database/supabase.js";
import type { Cursor } from "@/types/conversations.js";
import type { Enums, Tables, TablesUpdate } from "@/database.types.js";
import { AppError } from "@/shared/errors/app-error.js";
import { ERROR_CODES } from "@/shared/errors/error-codes.js";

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

async function getRecentMessagesForRetry(
  conversationId: string,
  limit: number,
  created_at: string,
) {
  const { data, error } = await supabase
    .from("messages")
    .select("id, role, content, created_at")
    .eq("conversation_id", conversationId)
    .lt("created_at", created_at)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  return data ?? [];
}

async function findMessageForEdit(id: string) {
  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function findCompletedAssistantReply(userMessageId: string) {
  const { data, error } = await supabase
    .from("messages")
    .select("id, conversation_id, role, content, status, created_at")
    .eq("reply_to_message_id", userMessageId)
    .eq("role", "assistant")
    .eq("status", "completed")
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function getMessagesAfter(
  message: Pick<Tables<"messages">, "id" | "created_at">,
  conversationId: string,
) {
  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .or(
      `created_at.gt.${message.created_at},and(created_at.eq.${message.created_at},id.gt.${message.id})`,
    )
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

async function getRecentMessagesBefore(
  message: Pick<Tables<"messages">, "id" | "created_at">,
  conversationId: string,
  limit: number,
) {
  const { data, error } = await supabase
    .from("messages")
    .select("id, role, content, created_at")
    .eq("conversation_id", conversationId)
    .neq("content", "")
    .or(
      `created_at.lt.${message.created_at},and(created_at.eq.${message.created_at},id.lt.${message.id})`,
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data ?? [];
}

async function deleteMessagesAfter(
  message: Pick<Tables<"messages">, "id" | "created_at">,
  conversationId: string,
) {
  const { data, error } = await supabase
    .from("messages")
    .delete()
    .eq("conversation_id", conversationId)
    .or(
      `created_at.gt.${message.created_at},and(created_at.eq.${message.created_at},id.gt.${message.id})`,
    )
    .select("*");

  if (error) throw error;
  return data ?? [];
}

async function restoreMessages(messages: Tables<"messages">[]) {
  const users = messages.filter(({ role }) => role === "user");
  const assistants = messages.filter(({ role }) => role === "assistant");

  for (const batch of [users, assistants]) {
    if (!batch.length) continue;
    const { error } = await supabase.from("messages").insert(batch);
    if (error) throw error;
  }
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

type UpdateMessageInput = {
  content?: string;
  replyToMessageId?: string | null;
  retryTime?: number | null;
  status?: Enums<"status">;
};

async function updateMessage(messageId: string, input: UpdateMessageInput) {
  const update: TablesUpdate<"messages"> = {
    updated_at: new Date().toISOString(),
  };

  if (input.content !== undefined) {
    update.content = input.content;
  }

  if (input.replyToMessageId !== undefined) {
    update.reply_to_message_id = input.replyToMessageId;
  }

  if (input.retryTime !== undefined) {
    update.retry_time = input.retryTime;
  }

  if (input.status !== undefined) {
    update.status = input.status;
  }

  const { data, error } = await supabase
    .from("messages")
    .update(update)
    .eq("id", messageId)
    .select(
      "id, conversation_id, role, content, status, created_at, updated_at",
    )
    .single();

  if (error) {
    throw error;
  }

  return data;
}

async function findById(id: string) {
  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .eq("id", id)
    .single();

  if (!data) {
    throw new AppError("Message Id not found", {
      statusCode: 404,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  if (error) {
    throw error;
  }

  return data;
}

export const messageRepository = {
  findConversationById,
  getConversationMessages,
  getRecentMessages,
  getRecentMessagesForRetry,
  findMessageForEdit,
  findCompletedAssistantReply,
  getMessagesAfter,
  getRecentMessagesBefore,
  deleteMessagesAfter,
  restoreMessages,
  createMessage,
  updateMessage,
  findById,
};
