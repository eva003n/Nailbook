import { compare, hash } from "bcrypt";
import jwt from "jsonwebtoken";
import { prisma } from "../../../shared/lib/index.js";
import { redis } from "../../../shared/lib/index.js";
import { _config } from "../../../shared/lib/index.js";
import { UnauthorizedError, AccountLockedError, AppError } from "../../../shared/types/errors.js";
import type { JwtPayload } from "../../../shared/middleware/auth.middleware.js";
import { getPrehash, hashLoginToken } from "@nailbook/core";
import { endSessions } from "../../../shared/lib/sessions.js";

interface LoginInput {
  email: string;
  password: string;
}

const SALT_ROUNDS = 12;
const ACCESS_TOKEN_EXPIRES = "1h";
const REFRESH_TOKEN_EXPIRES = "7d";

/** Account lockout after 5 failed attempts in 15 minutes. */
const FAILED_ATTEMPTS_KEY_PREFIX = "auth:failed_attempts:";
const LOCKOUT_KEY_PREFIX = "auth:lockout:";
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_SECONDS = 30 * 60; // 30 minutes
const RATE_WINDOW_SECONDS = 15 * 60; // 15 minutes

function signAccessToken(payload: JwtPayload): string {
  return jwt.sign(payload, _config.JWT_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRES });
}

function signRefreshToken(userId: string): string {
  return jwt.sign({ userId }, _config.JWT_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRES });
}

const usableLink = (token: string) => ({
  loginLinkHash: hashLoginToken(token), loginLinkExpiresAt: { gt: new Date() }, isActive: true, deletedAt: null,
});

/** The same answer for used, expired and made-up links. */
const linkExpired = () => new AppError("LINK_EXPIRED", 410, "This link has expired or was already used. Ask for a new one");

export const authService = {
  async login(input: LoginInput) {
    // --- Check account lockout ---
    const lockoutKey = LOCKOUT_KEY_PREFIX + input.email;
    const lockoutTTL = await redis.ttl(lockoutKey);
    if (lockoutTTL > 0) {
      throw new AccountLockedError(lockoutTTL);
    }

    const user = await prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user || user.deletedAt) {
      throw new UnauthorizedError("Invalid email or password");
    }

    // Nobody has a password until they open their one-time link.
    const isPasswordValid =
      user.passwordHash !== null && (await compare(getPrehash(_config.PASSWORD_PEPPER, input.password), user.passwordHash));
    if (!isPasswordValid) {
      // Increment failed attempts
      const failedKey = FAILED_ATTEMPTS_KEY_PREFIX + input.email;
      const attempts = await redis.incr(failedKey);
      await redis.expire(failedKey, RATE_WINDOW_SECONDS);

      // Lock account after max attempts
      if (attempts >= MAX_FAILED_ATTEMPTS) {
        await redis.setex(lockoutKey, LOCKOUT_DURATION_SECONDS, "locked");
        await redis.del(failedKey); // reset counter after lockout
        throw new AccountLockedError(LOCKOUT_DURATION_SECONDS);
      }

      throw new UnauthorizedError("Invalid email or password");
    }

    // Only someone who knows the password learns that the login is off.
    if (!user.isActive) throw new UnauthorizedError("This login is turned off. Ask the salon owner");

    // Successful login — clear failed attempts counter
    const failedKey = FAILED_ATTEMPTS_KEY_PREFIX + input.email;
    await redis.del(failedKey);


    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  },

  async refreshToken(token: string) {
    try {
      const decoded = jwt.verify(token, _config.JWT_SECRET) as { userId: string };

      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
      });

      if (!user || user.deletedAt || !user.isActive) {
        throw new UnauthorizedError("User not found or inactive");
      }

      const payload: JwtPayload = {
        userId: user.id,
        email: user.email,
        role: user.role,
      };

      const accessToken = signAccessToken(payload);
      const newRefreshToken = signRefreshToken(user.id);

      return { accessToken, refreshToken: newRefreshToken };
    } catch (error) {
      if (error instanceof UnauthorizedError) throw error;
      throw new UnauthorizedError("Invalid refresh token");
    }
  },

  async logout(_userId: string) {
    // Token revocation could be implemented with a Redis blocklist
    // For now, the client discards the tokens
    return;
  },

  async hashPassword(password: string): Promise<string> {
    return hash(getPrehash(_config.PASSWORD_PEPPER, password), SALT_ROUNDS);
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedError("User not found");

    const isCurrentValid =
      user.passwordHash !== null && (await compare(getPrehash(_config.PASSWORD_PEPPER, currentPassword), user.passwordHash));
    if (!isCurrentValid) {
      throw new UnauthorizedError("Current password is incorrect");
    }

    const passwordHash = await this.hashPassword(newPassword);
    await prisma.user.update({
      where: { id: userId },
      // A link that was still waiting could undo this change.
      data: { passwordHash, loginLinkHash: null, loginLinkExpiresAt: null },
    });
    const changedAt = Date.now();
    await endSessions(userId, changedAt);
    return changedAt;
  },

  /** Whose link this is, so the page can show them their login. */
  async checkLoginLink(token: string) {
    const user = await prisma.user.findFirst({ where: usableLink(token), select: { name: true, email: true } });
    if (!user) throw linkExpired();
    return user;
  },

  /** Uses the link up. Two people opening it at once can't both win. */
  async setPassword(token: string, password: string) {
    const user = await prisma.user.findFirst({ where: usableLink(token), select: { id: true, email: true, role: true } });
    if (!user) throw linkExpired();
    const passwordHash = await this.hashPassword(password);
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: user.id, ...usableLink(token) },
        data: { passwordHash, loginLinkHash: null, loginLinkExpiresAt: null },
      });
      if (count === 0) throw linkExpired();
      await tx.auditLog.create({
        data: { entityType: "User", entityId: user.id, action: "login.password_set", actorType: user.role === "OWNER" ? "OWNER" : "STAFF", actorId: user.id },
      });
    });
    await endSessions(user.id);
    await redis.del(LOCKOUT_KEY_PREFIX + user.email, FAILED_ATTEMPTS_KEY_PREFIX + user.email);
  },

  async me(user: { id: string }) {
    return await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });
  },
};
