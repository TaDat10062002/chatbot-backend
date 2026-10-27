import { supabase } from "../../infrastructure/database/supabase.js";
import { AppError } from "../../shared/errors/app-error.js";
import { ERROR_CODES } from "../../shared/errors/error-codes.js";

async function findAll() {
  const { data, error } = await supabase
    .from("conversations")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    throw new AppError("Không thể lấy danh sách cuộc trò chuyện", {
      statusCode: 500,
      code: ERROR_CODES.DATABASE_ERROR,
      cause: error,
    });
  }

  return data ?? [];
}

export const conversationRepository = {
  findAll,
};
