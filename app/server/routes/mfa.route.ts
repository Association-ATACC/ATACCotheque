import { Router } from "express";
import { verifyMfaLogin } from "../controllers/mfa.controller.js";
import { mfaLimiter } from "../lib/rateLimiter.js";

const router = Router();

router.post("/verify", mfaLimiter, verifyMfaLogin);

export default router;
