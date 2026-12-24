import { Router } from "express";
import { db } from "../../config/db.js";
import { verifyToken, approvedSeller } from "../../middleware/auth.js";
import { fail, toId } from "../../utils/helpers.js";

const router = Router();
const orders = db.collection("orders");
const list = (filter) => orders.find(filter).sort({ createdAt: -1 }).toArray();

router.get("/mine", verifyToken, async (req, res) => res.json(await list({ buyerId: req.user._id })));
router.get("/sales", approvedSeller, async (req, res) => res.json(await list({ sellerId: req.user._id })));

router.patch("/:id/ship", approvedSeller, async (req, res) => {
  const result = await orders.updateOne(
    { _id: toId(req.params.id), sellerId: req.user._id, status: "confirmed" },
    { $set: { status: "shipped", updatedAt: new Date() } }
  );
  if (!result.modifiedCount) throw fail(400, "Order cannot be shipped");
  res.json({ success: true });
});

router.patch("/:id/deliver", verifyToken, async (req, res) => {
  const result = await orders.updateOne(
    { _id: toId(req.params.id), $or: [{ buyerId: req.user._id }, { sellerId: req.user._id }], status: "shipped" },
    { $set: { status: "delivered", updatedAt: new Date() } }
  );
  if (!result.modifiedCount) throw fail(400, "Order is not shipped yet");
  res.json({ success: true });
});

export default router;