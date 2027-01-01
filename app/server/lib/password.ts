import bcrypt from "bcryptjs";
import prisma from "./prisma.js";

const MIN_LENGTH = 8;

/**
 * Changes the password of a user who knows the current one.
 * Returns the reason of the refusal, or null once it is changed.
 */
export const changePassword = async (
  userId: string,
  oldPassword: unknown,
  newPassword: unknown,
): Promise<string | null> => {
  if (typeof oldPassword !== "string" || !oldPassword) {
    return "L'ancien mot de passe est requis";
  }
  const password = typeof newPassword === "string" ? newPassword.trim() : "";
  if (password.length < MIN_LENGTH) {
    return `Le nouveau mot de passe doit contenir au moins ${MIN_LENGTH} caractères`;
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { password: true },
  });
  if (!(await bcrypt.compare(oldPassword.trim(), user.password))) {
    return "L'ancien mot de passe est incorrect";
  }
  if (await bcrypt.compare(password, user.password)) {
    return "Le nouveau mot de passe doit être différent de l'ancien";
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      password: await bcrypt.hash(password, 10),
      passwordChangeRequired: false,
      lastPasswordChange: new Date(),
    },
  });
  return null;
};
