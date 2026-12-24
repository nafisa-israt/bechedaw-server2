import { Router } from "express";
import { db } from "../../config/db.js";
import { verifyToken } from "../../middleware/auth.js";
import { fail, toId } from "../../utils/helpers.js";

const router = Router();
const reviews = db.collection("reviews");

router.get("/latest", async (req, res) => res.json(await reviews.find().sort({ createdAt: -1 }).limit(4).toArray()));
router.get("/mine", verifyToken, async (req, res) => res.json(await reviews.find({ reviewerId: req.user._id }).toArray()));

router.post("/", verifyToken, async (req, res) => {
  const rating = Number(req.body?.rating);
  const comment = String(req.body?.comment || "").trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !comment) throw fail(400, "Add a rating and comment");
  const order = await db.collection("orders").findOne({ _id: toId(req.body.orderId), buyerId: req.user._id, status: "delivered" });
  if (!order) throw fail(400, "Only delivered orders can be reviewed");
  if (await reviews.findOne({ orderId: order._id })) throw fail(409, "Already reviewed");
  await reviews.insertOne({
    orderId: order._id, reviewerId: req.user._id, sellerId: order.sellerId,
    listingId: order.listingId, rating, comment, createdAt: new Date(),
  });
  res.status(201).json({ success: true });
});

export default router;