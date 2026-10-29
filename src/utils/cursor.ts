import { Cursor } from "@/types/conversations.js";
import { cursorSchema } from "@/validation/conversations.schema.js";
import { beforeSchema } from "@/validation/message.schema.js";

export const encodeCursor = (cursor: Cursor): string => {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64");
};

export const decodeCursor = (value: string): Cursor => {
  const json = Buffer.from(value, "base64").toString("utf8");

  return cursorSchema.parse(JSON.parse(json));
};

export const decodeBefore = (value: string): Cursor => {
  const json = Buffer.from(value, "base64").toString("utf8");

  return beforeSchema.parse(JSON.parse(json));
};
