import { supabase } from "@/infrastructure/database/supabase.js";

async function createMessage(message: string) {
  let query = supabase.from("messages").insert({ 
    role: "user",
    content: message,
    

});
}

export const messageRepository = {
  createMessage,
};
