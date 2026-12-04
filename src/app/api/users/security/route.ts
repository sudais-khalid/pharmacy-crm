import { z } from "zod";
import { route, readJson, AppError } from "@/lib/api";
import { setStaffTotpRequired } from "@/modules/identity";

const schema = z.object({ requireStaffTotp: z.boolean() });

/**
 * Requires two-factor sign-in for every staff account of the pharmacy, or stops requiring it. Allowed while
 * the Pharmacy Admin is still asked for a code at sign-in, so an owner made to set up an authenticator can
 * switch the requirement off instead (it never turns off anyone's own authenticator).
 */
export const PUT = route("users.manage", async ({ req, user, svc }) => {
  // someone who owes a code from their own authenticator must enter it first
  if (user.secondFactor === "verify") throw new AppError(403, "Enter the code from your authenticator app first.", { code: "SECOND_FACTOR_REQUIRED" });
  return setStaffTotpRequired(svc, schema.parse(await readJson(req)).requireStaffTotp);
}, { allowSecondFactor: true });

export const dynamic = "force-dynamic";
