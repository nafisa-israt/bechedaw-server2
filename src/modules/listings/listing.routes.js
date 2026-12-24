import { Router } from "express";
import { db } from "../../config/db.js";
import { approvedSeller } from "../../middleware/auth.js";
import { fail, toId, escapeRegex } from "../../utils/helpers.js";

const router = Router();
const listings = db.collection("listings");
const PUBLIC = { $in: ["approved", "active"] };
const CONDITIONS = ["new", "like-new", "used", "refurbished"];
const SORTS = {
  newest: { createdAt: -1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  popular: { views: -1 },
};

async function clean(body = {}) {
  const { title, description, location, condition, categoryId, images } = body;
  const price = Number(body.price);
  if (![title, description, location].every((v) => typeof v === "string" && v.trim()))
    throw fail(400, "Title, description and location are required");
  if (!Number.isFinite(price) || price <= 0) throw fail(400, "Enter a valid price");
  if (!CONDITIONS.includes(condition)) throw fail(400, "Invalid condition");
  if (!Array.isArray(images) || !images.length || images.length > 5 ||
      !images.every((i) => typeof i === "string" && i.startsWith("https://")))
    throw fail(400, "Add 1 to 5 image links");
  const category = await db.collection("categories").findOne({ _id: toId(categoryId), isActive: true });
  if (!category) throw fail(400, "Select a valid category");
  return {
    title: title.trim(), description: description.trim(), location: location.trim(),
    condition, price, images, categoryId: category._id,
  };
}

router.get("/", async (req, res) => {
  const { search, category, condition, location, min, max, sort, featured } = req.query;
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 8, 1), 24);
  const filter = { status: PUBLIC, isDeleted: { $ne: true } };

  if (search) {
    const regex = { $regex: escapeRegex(search), $options: "i" };
    filter.$or = [{ title: regex }, { description: regex }];
  }
  if (category) filter.categoryId = toId(category);
  if (CONDITIONS.includes(condition)) filter.condition = condition;
  if (location) filter.location = { $regex: escapeRegex(location), $options: "i" };
  if (Number(min) > 0 || Number(max) > 0) {
    filter.price = {};
    if (Number(min) > 0) filter.price.$gte = Number(min);
    if (Number(max) > 0) filter.price.$lte = Number(max);
  }
  if (featured === "true") filter.isFeatured = true;

  const [items, total] = await Promise.all([
    listings.aggregate([
      { $match: filter },
      { $sort: { ...(SORTS[sort] || SORTS.newest), _id: -1 } },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      { $lookup: { from: "categories", localField: "categoryId", foreignField: "_id", as: "category" } },
      { $unwind: "$category" },
    ]).toArray(),
    listings.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
});

router.get("/mine", approvedSeller, async (req, res) => {
  res.json(await listings.find({ sellerId: req.user._id, isDeleted: { $ne: true } })
    .sort({ createdAt: -1 }).toArray());
});

router.get("/:id", async (req, res) => {
  const item = await listings.findOneAndUpdate(
    { _id: toId(req.params.id), status: { $in: ["approved", "active", "sold"] }, isDeleted: { $ne: true } },
    { $inc: { views: 1 } },
    { returnDocument: "after" }
  );
  if (!item) throw fail(404, "Listing not found");
  const [seller, category] = await Promise.all([
    db.collection("users").findOne(
      { _id: item.sellerId },
      { projection: { name: 1, businessName: 1, profileImage: 1 } }
    ),
    db.collection("categories").findOne({ _id: item.categoryId }),
  ]);
  res.json({ ...item, seller, category });
});

router.post("/", approvedSeller, async (req, res) => {
  const now = new Date();
  const result = await listings.insertOne({
    ...(await clean(req.body)),
    sellerId: req.user._id, status: "pending", isFeatured: false, views: 0,
    createdAt: now, updatedAt: now,
  });
  res.status(201).json({ id: result.insertedId });
});

router.patch("/:id", approvedSeller, async (req, res) => {
  const data = await clean(req.body);
  const result = await listings.updateOne(
    { _id: toId(req.params.id), sellerId: req.user._id, status: { $ne: "sold" }, isDeleted: { $ne: true } },
    { $set: { ...data, status: "pending", isFeatured: false, updatedAt: new Date() } }
  );
  if (!result.matchedCount) throw fail(404, "Listing not found or already sold");
  res.json({ success: true });
});

router.delete("/:id", approvedSeller, async (req, res) => {
  const result = await listings.updateOne(
    { _id: toId(req.params.id), sellerId: req.user._id },
    { $set: { isDeleted: true, updatedAt: new Date() } }
  );
  if (!result.matchedCount) throw fail(404, "Listing not found");
  res.json({ success: true });
});

export default router;