import path from "node:path";
import compression from "compression";
import express, { Router } from "express";

/** Serves the built frontend, with index.html as fallback for client-side routes. */
export const createClientRouter = (clientDir: string): Router => {
  const router = Router();

  router.use(compression());

  // Vite puts a content hash in the name of these files.
  router.use(
    "/assets",
    express.static(path.join(clientDir, "assets"), {
      immutable: true,
      maxAge: "1y",
      fallthrough: false,
    }),
  );
  router.use(express.static(clientDir));

  router.get("/{*path}", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile("index.html", { root: clientDir });
  });

  return router;
};
