// src/shared/utils/guardianAccount.ts
import mongoose from "mongoose";
import { UserModel, type UserDocument } from "../../infrastructure/database/models/User.model";
import { defaultPermissions, type UserRole } from "../../domain/entities/User.entity";
import { ConflictError } from "../errors/AppError";
import { normalizePhone, getPhoneMatchVariants } from "./phone";

export const escapeRegex = (str: string): string =>
  str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface GuardianContactResolution {
  existingGuardian: UserDocument | null;
  conflict?: {
    field: "email" | "phone" | "both";
    message: string;
  };
}

/**
 * Resolves whether a guardian email/phone pair matches an existing guardian account,
 * is brand new, or conflicts with another registered account.
 *
 * Uses UserModel.find() for phone lookups so a child's student login account
 * sharing the parent's phone never shadows the parent's guardian account.
 */
export async function resolveGuardianContact(params: {
  email?: string;
  phone?: string;
}): Promise<GuardianContactResolution> {
  const cleanEmail = (params.email || "").trim().toLowerCase();
  const rawPhone = (params.phone || "").trim();
  const cleanPhone = rawPhone ? normalizePhone(rawPhone) : "";

  const [userByEmail, usersByPhone] = await Promise.all([
    cleanEmail ? UserModel.findOne({ email: cleanEmail }) : null,
    cleanPhone
      ? UserModel.find({ phone: { $in: getPhoneMatchVariants(cleanPhone) } })
      : Promise.resolve([] as UserDocument[]),
  ]);

  if (userByEmail) {
    if (userByEmail.role !== "guardian") {
      return {
        existingGuardian: null,
        conflict: {
          field: "email",
          message: "An account with this email already exists. Please use a different email.",
        },
      };
    }

    const emailUserMatchesPhone = usersByPhone.some(
      (u) => u._id.toString() === userByEmail._id.toString(),
    );

    if (!emailUserMatchesPhone && usersByPhone.length > 0) {
      const conflictingAccount = usersByPhone.find(
        (u) =>
          u._id.toString() !== userByEmail._id.toString() &&
          u.role !== "student",
      );
      if (conflictingAccount) {
        return {
          existingGuardian: null,
          conflict: {
            field: "both",
            message:
              "This guardian email and phone number belong to two different registered accounts.",
          },
        };
      }
    }

    return { existingGuardian: userByEmail };
  }

  // No user found with cleanEmail — check if cleanPhone belongs to another account
  if (usersByPhone.length > 0) {
    const guardianByPhone = usersByPhone.find((u) => u.role === "guardian");
    if (guardianByPhone) {
      if (cleanEmail && guardianByPhone.email.toLowerCase() !== cleanEmail) {
        return {
          existingGuardian: null,
          conflict: {
            field: "phone",
            message:
              "An account with this phone number is already registered under a different email address.",
          },
        };
      }
      return { existingGuardian: guardianByPhone };
    }

    const nonStudentByPhone = usersByPhone.find((u) => u.role !== "student");
    if (nonStudentByPhone) {
      return {
        existingGuardian: null,
        conflict: {
          field: "phone",
          message: "An account with this phone number already exists. Please use a different phone number.",
        },
      };
    }
  }

  return { existingGuardian: null };
}

export interface CreateGuardianUserInput {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phone?: string;
  franchiseId?: string | mongoose.Types.ObjectId;
  academyId?: string | mongoose.Types.ObjectId;
}

/**
 * Creates a new guardian user or restores a soft-deleted guardian account
 * matching the email so MongoDB's unique email index never raises E11000.
 */
export async function createOrRestoreGuardianUser(
  input: CreateGuardianUserInput,
): Promise<UserDocument> {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanPhone = input.phone ? normalizePhone(input.phone.trim()) || input.phone.trim() : undefined;

  const existingRaw = await UserModel.collection.findOne({ email: cleanEmail });
  if (existingRaw) {
    if (existingRaw.role !== "guardian") {
      throw new ConflictError(
        "An account with this email already exists. Please use a different email.",
      );
    }

    await UserModel.collection.updateOne(
      { _id: existingRaw._id },
      {
        $unset: { deletedAt: 1 },
        $set: {
          passwordHash: input.passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          phone: cleanPhone || existingRaw.phone || "",
          isActive: true,
          isEmailVerified: true,
          ...(input.franchiseId
            ? { franchiseId: new mongoose.Types.ObjectId(input.franchiseId.toString()) }
            : {}),
          ...(input.academyId
            ? { academyId: new mongoose.Types.ObjectId(input.academyId.toString()) }
            : {}),
        },
      },
    );

    const restored = await UserModel.findById(existingRaw._id);
    if (restored) return restored;
  }

  return UserModel.create({
    email: cleanEmail,
    passwordHash: input.passwordHash,
    role: "guardian",
    firstName: input.firstName,
    lastName: input.lastName,
    phone: cleanPhone || undefined,
    isActive: true,
    isEmailVerified: true,
    permissions: defaultPermissions["guardian" as UserRole],
    fcmTokens: [],
    franchiseId: input.franchiseId,
    academyId: input.academyId,
  });
}
