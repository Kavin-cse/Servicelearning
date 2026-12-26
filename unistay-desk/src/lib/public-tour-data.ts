import "server-only";

import { createClient } from "@supabase/supabase-js";
import { isConfigured, publicEnv } from "@/lib/env";
import type { Database } from "@/types/database.generated";
import {
  buildPublicAvailability,
  emptyAvailability,
  type RawAvailabilityRow,
} from "@/lib/tour/availability";
import type { PublicAvailability } from "@/lib/tour/types";

export async function getPublicRoomAvailability(): Promise<PublicAvailability> {
  if (!isConfigured()) {
    return emptyAvailability(
      "unavailable",
      "Please check availability with staff.",
    );
  }
  try {
    const env = publicEnv();
    // Cookie-free anonymous client ensures public tour queries never inherit staff sessions.
    const client = createClient<Database>(env.url, env.key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
          }),
      },
    });
    const { data, error } = await client.rpc("public_room_availability");
    if (error || !Array.isArray(data)) {
      return emptyAvailability(
        "unavailable",
        "Live availability is temporarily unavailable. Please check with staff.",
      );
    }
    return buildPublicAvailability(data as RawAvailabilityRow[]);
  } catch {
    return emptyAvailability(
      "unavailable",
      "Live availability is temporarily unavailable. Please check with staff.",
    );
  }
}
