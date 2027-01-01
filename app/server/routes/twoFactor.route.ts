import { Router } from "express";
import { verifyTwoFactorLogin } from "../controllers/twoFactor.controller.js";
import { twoFactorLimiter } from "../lib/rateLimiter.js";

const router = Router();

router.post("/verify", twoFactorLimiter, verifyTwoFactorLogin);

export default router;
