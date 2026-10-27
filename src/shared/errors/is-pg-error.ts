import type { PostgrestError } from "@supabase/supabase-js";

const isNullableString = (value: unknown): value is string | null => (
  typeof value === 'string' || value === null
);

export const isPostgrestError = (error: unknown): error is PostgrestError => {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  return (
    "code" in error &&
    typeof error.code === "string" &&
    "message" in error &&
    typeof error.message === "string" &&
    "details" in error &&
    isNullableString(error.details) &&
    "hint" in error &&
    isNullableString(error.hint)
  );
};
