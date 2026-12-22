import { CartConflict } from "../../../lib/cart";
import { createClient } from "@supabase/supabase-js";
import { ZodError } from "zod";
import { Issue } from "../../../lib/model";
import { connect, read, save, session, origin } from "../../../lib/swiggy";
import { run } from "../../../lib/rooms";
export const maxDuration = 60;
export async function POST(req: Request) {
  const reply = (value: unknown, status = 200) =>
    Response.json(value, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  try {
    if (req.headers.get("origin") !== origin)
      return reply({ error: "Check APP_ORIGIN and open that URL." }, 403);
    const jwt = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (!jwt) return reply({ error: "Sign in first." }, 401);
    const auth = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const {
      data: { user },
    } = await auth.auth.getUser(jwt);
    if (!user?.email_confirmed_at)
      return reply({ error: "Sign in with a verified email." }, 401);
    const uid = user.id,
      b = await req.json();
    if (b.op === "connect") return reply(await connect(uid));
    if (b.op === "disconnect") {
      await save("food", {}, 0);
      await save("flow", {}, 0);
      return reply({});
    }
    const food = await read("food"),
      token = food?.uid === uid ? food?.token : undefined;
    if (b.op === "status") return reply({ connected: !!token });
    return reply(await run(uid, b, session(token)));
  } catch (e) {
    if (e instanceof CartConflict)
      return reply(
        { error: e.message, cartConflict: e.fingerprint, preview: e.preview },
        409,
      );
    if (e instanceof Issue || e instanceof ZodError)
      return reply(
        {
          error:
            e instanceof Issue ? e.message : "Check your input and try again.",
        },
        400,
      );
    const database = String((e as Error)?.name).includes("Prisma");
    return reply(
      {
        error: database
          ? "Room storage unavailable. Check the database connection and migration."
          : "Service unavailable. Check your connection and refresh.",
      },
      503,
    );
  }
}
