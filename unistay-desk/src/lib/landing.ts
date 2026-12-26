import "server-only";
import { createClient } from "@supabase/supabase-js";
import { isConfigured, publicEnv } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Database } from "@/types/database.generated";

type Amenity = Pick<
  Database["public"]["Tables"]["amenities"]["Row"],
  "slug" | "name" | "description"
>;
type Notice = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  created_at: string;
};
const defaultAmenities: Amenity[] = [
  {
    slug: "meals",
    name: "Three meals daily",
    description: "Breakfast, lunch and dinner, every day.",
  },
  {
    slug: "snacks",
    name: "Evening snacks",
    description: "A little break at 5:30 PM.",
  },
  {
    slug: "wifi",
    name: "Unlimited internet",
    description: "Stay connected for study, work and downtime.",
  },
  {
    slug: "power",
    name: "Power included",
    description: "Included in your monthly rent.",
  },
  {
    slug: "gym",
    name: "Shared gym",
    description: "Space to work out on the top floor.",
  },
  {
    slug: "washing-machines",
    name: "Four washing machines",
    description: "Shared laundry facilities on the top floor.",
  },
  {
    slug: "drying-area",
    name: "Clothes drying area",
    description: "A dedicated shared space on the top floor.",
  },
];
export async function landingData() {
  let notices: Notice[] = [];
  let amenities = defaultAmenities;
  if (isConfigured()) {
    try {
      const env = publicEnv();
      // A cookie-free anonymous client keeps staff sessions out of public reads.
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
      const noticeResult = await client
        .from("public_notices")
        .select("id,title,body,pinned,created_at")
        .order("pinned", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(20);
      if (!noticeResult.error) notices = (noticeResult.data ?? []) as Notice[];
      if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
        // Only these public amenity fields may leave this server-only query.
        const result = await supabaseAdmin()
          .from("amenities")
          .select("slug,name,description")
          .order("display_order")
          .limit(50)
          .abortSignal(AbortSignal.timeout(5000));
        if (!result.error && result.data?.length) amenities = result.data;
      }
    } catch {
      // Keep default amenities when the backend is unavailable.
    }
  }
  return { notices, amenities };
}
