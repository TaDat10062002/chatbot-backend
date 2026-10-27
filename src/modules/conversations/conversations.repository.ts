import { supabase } from "../../infrastructure/database/supabase.js";

async function findAll() {
  const conversations = supabase.from("conversations").select("*");

  console.log(conversations);
}

export const conversationRepository = {
  findAll,
};
