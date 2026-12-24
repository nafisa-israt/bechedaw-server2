import { db } from "../config/db.js";

export const notify = (userId, message) =>
  db.collection("notifications").insertOne({ userId, message, isRead: false, createdAt: new Date() });