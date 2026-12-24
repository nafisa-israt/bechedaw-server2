import { createRemoteJWKSet, jwtVerify } from "jose";
import { db } from "../config/db.js";
import { fail, toId } from "../utils/helpers.js";

const url = process.env.CLIENT_URL;
const JWKS = createRemoteJWKSet(new URL(`${url}/api/auth/jwks`));

export async function verifyToken(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) throw fail(401, "Please log in");

  let payload;
  try {
    ({ payload } = await jwtVerify(token, JWKS, { issuer: url, audience: url }));
  } catch {
    throw fail(401, "Invalid or expired token");
  }

  const user = await db.collection("users").findOne({ _id: toId(payload.sub) });
  if (!user || user.isBanned) throw fail(403, "Account not allowed");
  req.user = user;
  next();
}

export const allow = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw fail(403, "Forbidden");
  next();
};

export const approvedSeller = [
  verifyToken,
  allow("seller"),
  (req, res, next) => {
    if (req.user.sellerStatus !== "approved") throw fail(403, "Seller approval pending");
    next();
  },
];