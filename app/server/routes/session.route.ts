import { Router } from "express";
import {
  closeAllSessions,
  closeSession,
  getSessions,
} from "../controllers/session.controller.js";
import { verifyToken } from "../middlewares/verifyToken.js";

const router = Router();

router.use(verifyToken);

router.get("/", getSessions);
router.delete("/", closeAllSessions);
router.delete("/:id", closeSession);

export default router;
