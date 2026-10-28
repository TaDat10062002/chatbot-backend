import { Cursor } from "../types/conversations.js";
import { cursorSchema } from "../validation/conversations.schema.js";

export const encodeCursor = (cursor: Cursor): string => {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
};

export const decodeCursor = (value: string): Cursor => {
  const json = Buffer.from(value, "base64url").toString("utf8");

  return cursorSchema.parse(JSON.parse(json));
};
