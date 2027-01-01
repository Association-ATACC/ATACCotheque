import { Request, Response } from "express";
import prisma from "../lib/prisma.js";
import bcrypt from "bcryptjs";
import jwt, { JwtPayload } from "jsonwebtoken";
import { JWT_SECRET } from "../config/env.js";
import { cookieOptions, preAuthCookieOptions } from "../utils/cookieOptions.js";
import {
  getPaginationParams,
  createPaginationResponse,
  getSkip,
} from "../utils/pagination.js";
import { generatePreAuthToken, openSession } from "../utils/jwtHelper.js";
import {
  accountSelect,
  hasPasskey,
  hasTotp,
  needsOnboarding,
  removeAllAuthMethods,
} from "../lib/authMethods.js";
// import { Prisma } from '../generated/prisma/client.js';
import { PrismaClient, AppPermission } from "@prisma/client";

/**
 * Interface pour les données utilisateur dans les requêtes
 */
interface IUser {
  username: string;
  password: string;
  roleIds: Number[];
}

type SessionUserResponse = {
  id: string;
  username: string;
  roles: {
    id: number;
    name: string;
    color: string;
    permissions: string[];
  }[];
  requiredOnboarding: boolean;
};

/**
 * Récupère la liste des utilisateurs avec pagination, recherche et tri
 * Les mots de passe sont exclus des données retournées pour des raisons de sécurité
 *
 * @param req - Objet Request Express avec query params optionnels :
 *   - page: Numéro de la page (défaut: 1)
 *   - pageSize: Nombre d'éléments par page (défaut: 20)
 *   - search: Terme de recherche pour filtrer par nom d'utilisateur
 *   - sortBy: Champ de tri (défaut: 'username')
 *   - sortOrder: Ordre de tri 'asc' ou 'desc' (défaut: 'asc')
 * @param res - Objet Response Express
 * @returns Réponse JSON avec :
 *   - data: Tableau des utilisateurs (sans mot de passe)
 *   - pagination: Métadonnées de pagination
 * @throws {500} Erreur serveur lors de la récupération des utilisateurs
 *
 * @example
 * GET /api/users?page=1&pageSize=10&search=john&sortBy=username&sortOrder=asc
 */
export const getUsers = async (req: Request<{}, {}, IUser>, res: Response) => {
  const params = getPaginationParams(req, { sortBy: "username" });
  const { search, sortBy, sortOrder, pageSize } = params;
  const skip = getSkip(params.page, params.pageSize);

  // Construction de la condition de recherche
  const whereClause = search
    ? {
        username: { contains: search, mode: "insensitive" as const },
      }
    : {};

  try {
    // Compte total pour la pagination
    const totalCount = await prisma.user.count({ where: whereClause });

    // Récupération paginée avec tri
    const usersList = await prisma.user.findMany({
      where: whereClause,
      skip,
      take: pageSize,
      orderBy: { [sortBy]: sortOrder },
      include: {
        userRoles: {
          include: {
            role: true,
          },
        },
        _count: accountSelect._count,
      },
    });

    const sanitizedUsers = usersList.map((user) => {
      return {
        id: user.id,
        username: user.username,
        roles: user.userRoles.map((ur) => ur.role),
        requiredOnboarding: needsOnboarding(user),
      };
    });

    // Retour avec format pagination
    const response = createPaginationResponse(
      sanitizedUsers,
      totalCount,
      params,
    );
    return res.status(200).json(response);
  } catch (error) {
    return res
      .status(500)
      .json({ error: "Erreur lors de la récupération des utilisateurs" });
  }
};

/**
 * Supprime un utilisateur spécifique après vérification qu'il reste au moins un utilisateur
 *
 * @param req - Objet Request Express avec param :
 *   - userId: Identifiant de l'utilisateur à supprimer (string)
 * @param res - Objet Response Express
 * @returns Réponse JSON avec :
 *   - message: Confirmation de la suppression (200)
 *   - error: Message d'erreur si c'est le dernier utilisateur (403) ou erreur serveur (500)
 * @throws {403} Si la suppression rendrait le nombre d'utilisateurs nul
 * @throws {500} Erreur serveur lors de la suppression de l'utilisateur
 *
 * @example
 * DELETE /api/users/abc123
 */
export const deleteUser = async (
  req: Request<{ userId: string }, {}, IUser>,
  res: Response,
) => {
  const { userId } = req.params;
  const currentUserId = req.userId;

  if (userId === currentUserId) {
    return res
      .status(403)
      .json({ error: "Vous ne pouvez pas supprimer votre propre compte" });
  }

  try {
    await prisma.user.delete({
      where: { id: userId },
    });
    return res
      .status(200)
      .json({ message: "L'utilisateur à bien été supprimé" });
  } catch (error) {
    return res
      .status(500)
      .json({ error: "Erreur lors de la suppression de l'utilisateur" });
  }
};

/**
 * Crée un nouveau compte utilisateur avec mot de passe hashé
 *
 * @param req - Objet Request Express avec body :
 *   - username: Nom d'utilisateur (doit être unique)
 *   - password: Mot de passe en clair (sera hashé avec bcrypt)
 * @param res - Objet Response Express
 * @returns Réponse JSON avec :
 *   - Données de l'utilisateur créé sans mot de passe (201)
 *   - error: Message d'erreur si le nom existe déjà (400) ou erreur serveur (500)
 * @throws {400} Si le nom d'utilisateur existe déjà (erreur Prisma P2002)
 * @throws {500} Erreur serveur lors de la création de l'utilisateur
 *
 * @example
 * POST /api/users/signup
 * Body: { "username": "john.doe", "password": "secretPass123" }
 */
export const signupUser = async (
  req: Request<{}, {}, IUser>,
  res: Response,
) => {
  try {
    const { username, password, roleIds } = req.body;

    if (!roleIds || roleIds.length === 0) {
      return res
        .status(403)
        .json({ error: "L'utilisateur doit poséder au moins un role" });
    }

    if (!username || !password) {
      return res
        .status(400)
        .json({ error: "Le nom d'utilisateur et le mot de passe sont requis" });
    }

    const tusername = username.trim();
    if (tusername.length <= 3) {
      return res.status(400).json({
        error: "Le nom d'utilisateur doit contenir au moins 4 caratères",
      });
    }

    const tpassword = password.trim();
    if (tpassword.length < 8) {
      return res
        .status(400)
        .json({ error: "Le mot de passe doit contenir au moins 8 caractères" });
    }

    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(tpassword, saltRounds);

    const user = await prisma.user.create({
      data: {
        username: tusername,
        password: hashedPassword,
        passwordChangeRequired: true,
        userRoles: {
          create: roleIds.map((id) => ({
            roleId: Number(id),
          })),
        },
      },
      include: {
        userRoles: { include: { role: true } },
        _count: accountSelect._count,
      },
    });

    const sanitizedUser: SessionUserResponse = {
      id: user.id,
      username: user.username,
      roles: user.userRoles.map((ur) => ur.role),
      requiredOnboarding: needsOnboarding(user),
    };

    return res.status(201).json(sanitizedUser);
  } catch (error: any) {
    if (error.code === "P2002") {
      return res.status(400).json({
        error: `Le nom d'utilisateur "${req.body.username}" existe déjà`,
      });
    }
    return res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * Connexion par mot de passe :
 *   - avec la 2FA, le code est demandé ensuite (POST /user/mfa/verify) ;
 *   - sans 2FA mais avec une passkey, elle est refusée : sinon, le mot de
 *     passe seul contournerait la passkey ;
 *   - sans aucun des deux, la session ne donne accès qu'à l'onboarding.
 *
 * @param req - Objet Request Express avec body :
 *   - username: Nom d'utilisateur
 *   - password: Mot de passe en clair
 * @param res - Objet Response Express
 * @returns Réponse JSON avec :
 *   - Données de l'utilisateur sans mot de passe (200) + cookie JWT
 *   - error: Message d'erreur si identifiants incorrects (401)
 * @throws {401} Si le nom d'utilisateur n'existe pas ou si le mot de passe est incorrect
 * @throws {403} Si le compte ne se connecte qu'avec une passkey
 *
 * @example
 * POST /api/users/login
 * Body: { "username": "john.doe", "password": "secretPass123" }
 */
export const loginUser = async (req: Request<{}, {}, IUser>, res: Response) => {
  const { username, password } = req.body;

  const user = await prisma.user.findUnique({
    where: { username },
    select: {
      id: true,
      username: true,
      password: true,
      ...accountSelect,
    },
  });

  if (!user) {
    // Délai constant pour empêcher l'énumération d'utilisateurs par timing attack
    await bcrypt.compare(
      password,
      "$2b$10$invalidhashXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX",
    );
    return res
      .status(401)
      .json({ error: `Nom d'utilisateur ou mot de passe incorrect.` });
  }

  // Les mots de passe sont enregistrés sans espaces au début ni à la fin
  const match = await bcrypt.compare(password.trim(), user.password);

  if (!match) {
    return res
      .status(401)
      .json({ error: `Nom d'utilisateur ou mot de passe incorrect.` });
  }

  if (hasTotp(user)) {
    const preAuthToken = generatePreAuthToken(user.id, user.username);
    res.cookie("pre_auth_jwt", preAuthToken, preAuthCookieOptions);
    return res.status(200).json({ requiresMfa: true });
  }

  if (hasPasskey(user)) {
    return res.status(403).json({
      error:
        "Ce compte se connecte avec une passkey. Si vous n'y avez plus accès, contactez un administrateur.",
    });
  }

  return res.status(200).json(await openSession(res, user.id));
};

/**
 * Déconnecte l'utilisateur en supprimant le cookie JWT
 *
 * @param req - Objet Request Express
 * @param res - Objet Response Express
 * @returns Réponse JSON avec message de confirmation (200)
 *
 * @example
 * POST /api/users/logout
 */
export const logoutUser = (req: Request, res: Response) => {
  res.clearCookie("jwt", cookieOptions);
  res.clearCookie("pre_auth_jwt", preAuthCookieOptions);
  res.status(200).json({ message: "Déconnexion réussie" });
};

/**
 * Vérifie la validité de la session utilisateur via le JWT cookie
 * Renouvelle automatiquement le cookie si la session est valide
 *
 * @param req - Objet Request Express avec cookie JWT
 * @param res - Objet Response Express
 * @returns Réponse JSON avec :
 *   - username: Nom d'utilisateur si session valide (200) + cookie renouvelé
 *   - error: Message d'erreur si non autorisé (401) ou session invalide (403)
 * @throws {401} Si aucun token n'est fourni
 * @throws {403} Si le token est invalide ou malformé
 *
 * @example
 * GET /api/users/verify
 */
export const verifyUser = async (req: Request, res: Response) => {
  const token = req.cookies?.jwt;

  if (!token) {
    return res.status(401).json({ error: "Accès non autorisé" });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
    if (typeof decoded !== "object" || !decoded.userId) {
      return res.status(403).json({ error: "Session invalide" });
    }

    // Récupérer l'utilisateur complet avec ses rôles et permissions
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: {
        userRoles: {
          include: {
            role: {
              select: {
                id: true,
                name: true,
                color: true,
                permissions: true,
              },
            },
          },
        },
        _count: accountSelect._count,
      },
    });

    if (!user) {
      res.clearCookie("jwt", cookieOptions);
      return res.status(401).json({ error: "Utilisateur non trouvé" });
    }

    res.cookie("jwt", token, cookieOptions);

    const sanitizedUser: SessionUserResponse = {
      id: user.id,
      username: user.username,
      roles: user.userRoles.map((ur) => ur.role),
      requiredOnboarding: needsOnboarding(user),
    };
    res.status(200).json(sanitizedUser);
  } catch (error) {
    res.clearCookie("jwt", cookieOptions);
    res.status(401).json({ error: "Session invalide" });
  }
};

/**
 * Met à jour un utilisateur existant
 *
 * @param req - Objet Request Express avec param :
 *   - userId: Identifiant de l'utilisateur à modifier (string)
 *   - body: { username?: string, password?: string }
 * @param res - Objet Response Express
 * @returns Réponse JSON avec :
 *   - Données de l'utilisateur mis à jour sans mot de passe (200)
 *   - error: Message d'erreur si le nom existe déjà (400) ou erreur serveur (500)
 * @throws {400} Si le nom d'utilisateur existe déjà
 * @throws {500} Erreur serveur lors de la mise à jour de l'utilisateur
 *
 * @example
 * PUT /api/users/abc123
 * Body: { "username": "john.doe", "password": "newPass123" }
 */
export const updateUser = async (
  req: Request<{ userId: string }, {}, Partial<IUser>>,
  res: Response,
) => {
  try {
    const { userId } = req.params;
    const { username, password, roleIds } = req.body;
    const currentUserId = req.userId;

    // réupère l'utilisateur entrain d'être modifier
    const existingUser = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        userRoles: { include: { role: true } },
      },
    });

    // si l'utilisateur modifié existe pas erreur
    if (!existingUser) {
      return res.status(404).json({ error: "L'utilisateur n'existe pas" });
    }

    const updateData: any = {};
    let usernameChanged = false;
    // Si username modifier, l'appliqué (le formulaire l'envoie toujours)
    if (username && username.trim() !== existingUser.username) {
      const tusername = username.trim();
      if (tusername.length <= 3) {
        return res.status(400).json({
          error: "Le nom d'utilisateur doit contenir au moins 4 caratères",
        });
      }
      updateData.username = tusername;
      usernameChanged = true;
    }
    // Si mot de passe donné, le hashé et appliqué
    if (password) {
      const tpassword = password.trim();
      if (tpassword.length < 8) {
        return res.status(400).json({
          error: "Le mot de passe doit contenir au moins 8 caractères",
        });
      }
      const saltRounds = 10;
      updateData.password = await bcrypt.hash(tpassword, saltRounds);
      updateData.passwordChangeRequired = true;
    }

    // si roles modifier, appliqué avec vérification
    if (roleIds) {
      // si plus aucun role, erreur
      if (roleIds.length === 0) {
        return res
          .status(400)
          .json({ error: "Un utilisateur doit avoir au moins un rôle" });
      }

      // si l'utilisateur se modifie lui-même
      if (userId === currentUserId) {
        // détails des nouveaux rôles demandés
        const requestedRoles = await prisma.role.findMany({
          where: { id: { in: roleIds.map((id) => Number(id)) } },
        });

        // vérifier si au moins un de ces rôles possède la permission MANAGE_USERS
        const hasAdminPermission = requestedRoles.some((role) =>
          role.permissions.includes("MANAGE_USERS"),
        );

        // Si il était admin et qu'il essaie de retirer son propre accès, erreur
        if (!hasAdminPermission) {
          return res.status(403).json({
            error:
              "Vous ne pouvez pas vous retirer la permission de gérer les utilisateurs.",
          });
        }
      }

      updateData.userRoles = {
        deleteMany: {},
        create: roleIds.map((id) => ({ roleId: Number(id) })),
      };
    }

    // Les passkeys et la 2FA portent l'ancien nom : elles sont à recréer
    const user = await prisma.$transaction(async (tx) => {
      if (usernameChanged) await removeAllAuthMethods(tx, userId);
      return tx.user.update({
        where: { id: userId },
        data: updateData,
        include: {
          userRoles: { include: { role: true } },
          _count: accountSelect._count,
        },
      });
    });

    const sanitizedUser: SessionUserResponse = {
      id: user.id,
      username: user.username,
      roles: user.userRoles.map((ur) => ur.role),
      requiredOnboarding: needsOnboarding(user),
    };
    res.status(200).json(sanitizedUser);
  } catch (error: any) {
    if (error?.code === "P2002") {
      return res.status(400).json({
        error: `Le nom d'utilisateur "${req.body.username}" existe déjà`,
      });
    }
    return res
      .status(500)
      .json({ error: "Erreur lors de la mise à jour de l'utilisateur" });
  }
};
