import { Router } from "express";
import {
  getPasskeyChallenge,
  verifyPasskeyLogin,
} from "../controllers/passkey.controller.js";
import { passkeyLimiter } from "../lib/rateLimiter.js";

const router = Router();

router.get("/challenge", getPasskeyChallenge);
router.post("/verify", passkeyLimiter, verifyPasskeyLogin);

export default router;
