import { Router } from "express";
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { db } from "../../config/db.js";
import { verifyToken, allow } from "../../middleware/auth.js";
import { fail, toId } from "../../utils/helpers.js";
import { notify } from "../../utils/notify.js";

const router = Router();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const orders = db.collection("orders");
const payments = db.collection("payments");
const listings = db.collection("listings");
const available = { status: { $in: ["approved", "active"] }, isDeleted: { $ne: true } };

router.post("/checkout", verifyToken, allow("user", "seller"), async (req, res) => {
  const address = String(req.body?.shippingAddress || "").trim();
  if (address.length < 5) throw fail(400, "Enter your shipping address");
  const item = await listings.findOne({ _id: toId(req.body.listingId), ...available });
  if (!item) throw fail(400, "Item is not available");
  if (item.sellerId.equals(req.user._id)) throw fail(400, "You cannot buy your own item");

  const order = await orders.findOneAndUpdate(
    { buyerId: req.user._id, listingId: item._id, status: "pending" },
    {
      $set: { amount: item.price, shippingAddress: address, updatedAt: new Date() },
      $setOnInsert: { sellerId: item.sellerId, listingTitle: item.title, paymentStatus: "unpaid", createdAt: new Date() },
    },
    { upsert: true, returnDocument: "after" }
  );
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{ quantity: 1, price_data: { currency: "bdt", unit_amount: Math.round(item.price * 100), product_data: { name: item.title } } }],
    success_url: `${process.env.SERVER_URL}/api/payments/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.CLIENT_URL}/payment?status=cancelled`,
  });
  await payments.insertOne({
    orderId: order._id, transactionId: `BD-${randomUUID()}`, sessionId: session.id,
    amount: item.price, method: "stripe", status: "pending", createdAt: new Date(),
  });
  res.json({ url: session.url });
});

router.get("/success", async (req, res) => {
  const done = (status) => res.redirect(`${process.env.CLIENT_URL}/payment?status=${status}`);
  const session = await stripe.checkout.sessions.retrieve(String(req.query.session_id));
  if (session.payment_status !== "paid") return done("failed");

  const payment = await payments.findOneAndUpdate(
    { sessionId: session.id, status: "pending" },
    { $set: { status: "paid", gatewayResponse: { paymentIntent: session.payment_intent } } }
  );
  if (!payment) {
    const old = await payments.findOne({ sessionId: session.id });
    return done(old?.status === "paid" ? "success" : "failed");
  }
  const order = await orders.findOne({ _id: payment.orderId });
  const claimed = await listings.updateOne({ _id: order.listingId, ...available }, { $set: { status: "sold" } });

  if (!claimed.modifiedCount) {
    await stripe.refunds.create({ payment_intent: session.payment_intent });
    await payments.updateOne({ _id: payment._id }, { $set: { status: "refunded" } });
    await orders.updateOne({ _id: order._id, paymentStatus: { $ne: "paid" } }, { $set: { status: "cancelled", paymentStatus: "refunded" } });
    return done("refunded");
  }
  await orders.updateOne({ _id: order._id }, { $set: { status: "confirmed", paymentStatus: "paid", updatedAt: new Date() } });
  await Promise.all([
    notify(order.sellerId, `New order for ${order.listingTitle}`),
    notify(order.buyerId, `Payment successful for ${order.listingTitle}`),
  ]);
  done("success");
});

export default router;