import { Router } from "express";
import { verifyToken } from "../middlewares/verifyToken.js";
import {
  changeFirstPassword,
  getOnboardingStatus,
} from "../controllers/onboarding.controller.js";

const router = Router();

router.get("/status", verifyToken, getOnboardingStatus);
router.post("/password-change", verifyToken, changeFirstPassword);

export default router;
