import { ObjectId } from "mongodb";

export const fail = (status, message) => Object.assign(new Error(message), { status });

export const toId = (value) => {
  if (!ObjectId.isValid(value)) throw fail(400, "Invalid id");
  return new ObjectId(value);
};

export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");