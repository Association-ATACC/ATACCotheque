import express, { Request, Response } from "express";
import cors from "cors";
import healthRouter from "./routes/health.route.js";
import userRouter from "./routes/user.route.js";
import roleRouter from "./routes/role.route.js";
import onboardingRouter from "./routes/onboarding.route.js";
import mfaRouter from "./routes/mfa.route.js";
import passkeyRouter from "./routes/passkey.route.js";
import majorRouter from "./routes/major.route.js";
import levelRouter from "./routes/level.route.js";
import parcoursRouter from "./routes/parcours.route.js";
import examTypeRouter from "./routes/examType.route.js";
import courseRouter from "./routes/course.route.js";
import exportRouter from "./routes/export.route.js";
import searchRouter from "./routes/search.route.js";
import { createClientRouter } from "./routes/client.route.js";
import {
  API_PREFIX,
  CLIENT_DIR,
  CORS_ORIGIN,
  HOST,
  PORT,
  TRUST_PROXY,
} from "./config/env.js";

import cookieParser from "cookie-parser";
import pastExam from "./routes/pastExam.route.js";

const app = express();

const api = express.Router();

// Decides which X-Forwarded-For hops are used for req.ip and rate limiting.
app.set("trust proxy", TRUST_PROXY);
app.disable("x-powered-by");

// Middleware
app.use((_req, res, next) => {
  res.setHeader(
    "Permissions-Policy",
    "geolocation=(), microphone=(), camera=(), payment=(), usb=(), fullscreen=(self)",
  );
  next();
});
app.use(
  cors({
    origin: CORS_ORIGIN,
    credentials: true,
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Routes
api.use("/health", healthRouter);
api.use("/auth/passkey", passkeyRouter);
api.use("/user/mfa", mfaRouter);
api.use("/user", userRouter);
api.use("/role", roleRouter);
api.use("/onboarding", onboardingRouter);
api.use("/major", majorRouter);
api.use("/level", levelRouter);
api.use("/parcours", parcoursRouter);
api.use("/course", courseRouter);
api.use("/examType", examTypeRouter);
api.use("/pastExam", pastExam);
api.use("/export", exportRouter);

app.use(API_PREFIX || "/", api);
app.use("/meili", searchRouter);

if (CLIENT_DIR) {
  // Unknown API routes must not fall through to the frontend.
  app.use([API_PREFIX, "/meili"].filter(Boolean), (_req, res) => {
    res.status(404).json({ error: "Route introuvable" });
  });
  app.use(createClientRouter(CLIENT_DIR));
}

// JWT_SECRET
if (!process.env.JWT_SECRET) {
  throw new Error(
    "JWT_SECRET environment variable is not defined. Server stopped.",
  );
}
export const JWT_SECRET = process.env.JWT_SECRET;

const onListening = () => {
  console.log(`App listening on ${HOST ?? "*"}:${PORT}`);
};

if (HOST) {
  app.listen(PORT, HOST, onListening);
} else {
  app.listen(PORT, onListening);
}
