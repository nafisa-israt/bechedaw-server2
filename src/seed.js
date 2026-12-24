import { db, connectDB } from "./config/db.js";

const data = {
  Electronics: ["phone", [["iPhone 12 128GB", 32000], ["Dell Latitude Laptop", 28000], ["Sony Headphones", 7500], ["Canon DSLR Camera", 35000]]],
  Furniture: ["furniture", [["Wooden Study Table", 4500], ["Office Chair", 3800], ["Queen Size Bed", 16000], ["Bookshelf", 3200]]],
  Vehicles: ["motorcycle", [["Yamaha FZS", 165000], ["Honda Dio Scooter", 110000], ["Mountain Bicycle", 9500], ["Bajaj Pulsar 150", 125000]]],
  Books: ["books", [["HSC Science Book Set", 900], ["English Literature Collection", 1200], ["JavaScript Guide", 650], ["IELTS Preparation Set", 800]]],
  Fashion: ["fashion", [["Jamdani Saree", 4200], ["Leather Jacket", 2800], ["Sneakers", 2200], ["Wrist Watch", 1800]]],
  "Home Appliances": ["appliance", [["Walton Refrigerator", 22000], ["Microwave Oven", 7000], ["Washing Machine", 14000], ["Rice Cooker", 1500]]],
};
const places = ["Dhaka", "Chattogram", "Sylhet", "Rajshahi"];

await connectDB();
const seller = await db.collection("users").findOne({ email: process.argv[2] });
if (!seller) {
  console.log("Register first, then run: npm run seed -- your@email.com");
  process.exit(1);
}
if (await db.collection("listings").countDocuments({ sellerId: seller._id })) {
  console.log("Already seeded");
  process.exit(0);
}
await db.collection("users").updateOne({ _id: seller._id }, { $set: { role: "seller", sellerStatus: "approved" } });

let n = 0;
for (const [name, [tag, products]] of Object.entries(data)) {
  const category = await db.collection("categories").findOneAndUpdate(
    { name },
    { $setOnInsert: {
        name, description: `Pre-owned ${name.toLowerCase()}`,
        image: `https://loremflickr.com/800/600/${tag}?lock=${name.length}`,
        isActive: true, createdAt: new Date(),
    } },
    { upsert: true, returnDocument: "after" }
  );
  await db.collection("listings").insertMany(products.map(([title, price], i) => {
    n++;
    const date = new Date(Date.now() - n * 3600000);
    return {
      title, price, categoryId: category._id, sellerId: seller._id,
      description: `${title} in good working condition. Inspect before you buy.`,
      images: [`https://loremflickr.com/800/600/${tag}?lock=${n}`],
      condition: i % 2 ? "used" : "like-new", location: places[i],
      status: "approved", isFeatured: i === 0 || n === 2 || n === 6, views: n * 7,
      createdAt: date, updatedAt: date,
    };
  }));
}
console.log("Seeded 24 listings");
process.exit(0);