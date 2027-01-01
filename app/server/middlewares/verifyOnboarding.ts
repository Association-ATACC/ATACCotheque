import { Request, Response, NextFunction } from "express";
import { accountSelect, hasAuthMethod } from "../lib/authMethods.js";
import prisma from "../lib/prisma.js";

export const verifyOnboardingCompleted = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    // Vérifier les étapes d'onboarding restantes pour l'utilisateur
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: accountSelect,
    });

    if (!user) {
      return res.status(401).json({ error: "Utilisateur non trouvé" });
    }

    const needPasswordChange = user.passwordChangeRequired;
    const needAuthMethod = !hasAuthMethod(user);

    if (needPasswordChange || needAuthMethod) {
      return res.status(403).json({
        error: "Onboarding incomplet",
        onboardingSteps: {
          passwordChangeRequired: needPasswordChange,
          authMethodRequired: needAuthMethod,
        },
      });
    }

    next();
  } catch (error) {
    return res
      .status(500)
      .json({ error: "Erreur lors de la vérification de l'onboarding" });
  }
};
