import { Router } from "express";
import {
  addPasskey,
  deletePasskey,
  disableTotp,
  enableTotp,
  getAuthMethods,
  getPasskeyOptions,
  initTotp,
  renamePasskey,
  updatePassword,
} from "../controllers/authMethods.controller.js";
import { passwordLimiter } from "../lib/rateLimiter.js";
import { verifyRecentLogin } from "../middlewares/verifyRecentLogin.js";
import { verifyToken } from "../middlewares/verifyToken.js";

const router = Router();

// Also used by the onboarding, which must not be complete to reach them.
router.use(verifyToken);

router.get("/", getAuthMethods);

// The current password is asked: no need for a recent login.
router.put("/password", passwordLimiter, updatePassword);

router.post("/passkeys/options", verifyRecentLogin, getPasskeyOptions);
router.post("/passkeys", verifyRecentLogin, addPasskey);
router.patch("/passkeys/:id", renamePasskey);
router.delete("/passkeys/:id", verifyRecentLogin, deletePasskey);

router.post("/totp/init", verifyRecentLogin, initTotp);
router.post("/totp/verify", verifyRecentLogin, enableTotp);
router.delete("/totp", verifyRecentLogin, disableTotp);

export default router;
