import { Request, Response } from "express";
import prisma from "../lib/prisma.js";
import { accountSelect, hasAuthMethod } from "../lib/authMethods.js";

/*
 * Récupère les informations d'onboarding de l'utilisateur connecté
 *
 * @param req - Objet Request Express avec userId attaché par verifyToken
 * @param res - Objet Response Express
 * @returns Réponse JSON avec :
 *   - onboardingComplete: Indique si l'onboarding est complet
 *   - steps: Détail des étapes d'onboarding (changement de mot de passe, première passkey ou 2FA)
 * @throws {404} Si l'utilisateur n'est pas trouvé
 * @throws {500} Erreur serveur lors de la récupération des informations d'onboarding
 *
 */
export const getOnboardingStatus = async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: accountSelect,
    });

    if (!user) {
      return res.status(404).json({ error: "Utilisateur non trouvé" });
    }

    const authMethodCompleted = hasAuthMethod(user);
    const onboardingComplete =
      !user.passwordChangeRequired && authMethodCompleted;

    return res.status(200).json({
      onboardingComplete,
      Steps: {
        passwordChange: {
          required: user.passwordChangeRequired,
          completed: !user.passwordChangeRequired,
        },
        authMethod: {
          completed: authMethodCompleted,
        },
      },
    });
  } catch (error) {
    return res.status(500).json({ error: "Erreur d'onboarding" });
  }
};
