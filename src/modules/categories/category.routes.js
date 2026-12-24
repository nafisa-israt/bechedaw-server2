import { Router } from "express";
import { db } from "../../config/db.js";
import { verifyToken, allow } from "../../middleware/auth.js";
import { fail, toId } from "../../utils/helpers.js";

const router = Router();
const categories = db.collection("categories");
const admin = [verifyToken, allow("admin")];

const clean = (body = {}) => {
  const { name, description, image, isActive = true } = body;
  if (![name, description, image].every((v) => typeof v === "string" && v.trim()))
    throw fail(400, "Name, description and image are required");
  return { name: name.trim(), description: description.trim(), image, isActive: Boolean(isActive) };
};

router.get("/", async (req, res) => {
  res.json(await categories.aggregate([
    { $match: { isActive: true } },
    { $lookup: {
        from: "listings", localField: "_id", foreignField: "categoryId", as: "items",
        pipeline: [{ $match: { status: { $in: ["approved", "active"] }, isDeleted: { $ne: true } } }],
    } },
    { $addFields: { count: { $size: "$items" } } },
    { $project: { items: 0 } },
    { $sort: { count: -1, name: 1 } },
  ]).toArray());
});

router.get("/all", admin, async (req, res) => {
  res.json(await categories.find().sort({ name: 1 }).toArray());
});

router.post("/", admin, async (req, res) => {
  const result = await categories.insertOne({ ...clean(req.body), createdAt: new Date() });
  res.status(201).json({ id: result.insertedId });
});

router.patch("/:id", admin, async (req, res) => {
  const result = await categories.updateOne({ _id: toId(req.params.id) }, { $set: clean(req.body) });
  if (!result.matchedCount) throw fail(404, "Category not found");
  res.json({ success: true });
});

router.delete("/:id", admin, async (req, res) => {
  const _id = toId(req.params.id);
  if (await db.collection("listings").countDocuments({ categoryId: _id }))
    throw fail(409, "Category has listings and cannot be deleted");
  await categories.deleteOne({ _id });
  res.json({ success: true });
});

export default router;