import { Router, Request, Response } from "express";
import { MEILI_HOST, MEILI_MASTER_KEY } from "../config/env.js";

const router = Router();

const SEARCH_TIMEOUT_MS = 10_000;

/**
 * Forwards the public search to Meilisearch.
 * This is the only Meilisearch route exposed, and the key never leaves the server.
 */
router.post("/indexes/exams/search", async (req: Request, res: Response) => {
  try {
    const response = await fetch(
      `${MEILI_HOST}/indexes/exams/search`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${MEILI_MASTER_KEY}`,
        },
        body: JSON.stringify(req.body ?? {}),
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      },
    );
    const body = await response.text();
    return res.status(response.status).type("application/json").send(body);
  } catch (error) {
    console.error("Meilisearch unreachable:", error);
    return res.status(502).json({ error: "Moteur de recherche indisponible" });
  }
});

export default router;
