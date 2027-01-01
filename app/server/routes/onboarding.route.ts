import { Router } from "express";
import { verifyToken } from "../middlewares/verifyToken.js";
import { getOnboardingStatus } from "../controllers/onboarding.controller.js";

const router = Router();

router.get("/status", verifyToken, getOnboardingStatus);

export default router;
