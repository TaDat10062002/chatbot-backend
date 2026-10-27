import { supabase } from "../../infrastructure/database/supabase.js";
import { AppError } from "../../shared/errors/app-error.js";
import { ERROR_CODES } from "../../shared/errors/error-codes.js";

async function findAll() {
  const { data, error } = await supabase
    .from("conversations")
    .select("*")
    .order("created_ata", { ascending: false });

  if (error) {
    throw error;
  }

  return data ?? [];
}

export const conversationRepository = {
  findAll,
};
