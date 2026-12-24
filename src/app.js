import express from "express";
import cors from "cors";
import categoryRoutes from "./modules/categories/category.routes.js";
import listingRoutes from "./modules/listings/listing.routes.js";
import paymentRoutes from "./modules/payments/payment.routes.js";
import orderRoutes from "./modules/orders/order.routes.js";
import reviewRoutes from "./modules/reviews/review.routes.js";


const app = express();
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json({ limit: "1mb" }));

app.get("/", (req, res) => res.send("Bechedaw API running"));
app.use("/api/categories", categoryRoutes);
app.use("/api/listings", listingRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/reviews", reviewRoutes);
app.use((req, res) => res.status(404).json({ message: "Route not found" }));
app.use((err, req, res, next) => {
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ message: err.status ? err.message : "Something went wrong" });
});

export default app;