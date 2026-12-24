import { connectDB } from "./config/db.js";
import app from "./app.js";

await connectDB();
const { db } = await import("./config/db.js");
await db.collection("reviews").createIndex({ orderId: 1 }, { unique: true });
await db.collection("payments").createIndex({ transactionId: 1 }, { unique: true });
app.listen(process.env.PORT || 5000, () => console.log("Server running"));