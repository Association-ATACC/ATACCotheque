import { NextFunction, Request, Response } from "express";

/** Rejects a request from its Content-Length, before anything is buffered. */
export const limitBodySize =
  (maxBytes: number) => (req: Request, res: Response, next: NextFunction) => {
    const length = Number(req.headers["content-length"]);

    if (!Number.isFinite(length)) {
      return res.status(411).json({ error: "Taille de la requête inconnue" });
    }
    if (length > maxBytes) {
      return res.status(413).json({ error: "Fichier trop volumineux" });
    }
    next();
  };
