import { z } from "zod";
import { route, readJson } from "@/lib/api";
import { disableOwnSecondFactor } from "@/modules/identity";

const schema = z.union([z.object({ code: z.string().trim().min(6).max(10) }), z.object({ password: z.string().min(1).max(200) })]);

/** Turns one's own two-factor sign-in off, with a current code or the account password. */
export const POST = route(null, async ({ req, user, svc }) => disableOwnSecondFactor(user.id, schema.parse(await readJson(req)), svc.meta));

export const dynamic = "force-dynamic";
