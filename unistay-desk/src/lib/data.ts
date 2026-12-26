import "server-only";
import { requireStaff } from "@/lib/auth/session";
export async function roomData() {
  const { client } = await requireStaff();
  const [rooms, beds, rates] = await Promise.all([
    client.from("rooms").select("*").order("id"),
    client
      .from("bed_status")
      .select("*")
      .eq("enabled", true)
      .order("room_id")
      .order("label"),
    client.from("rent_rates").select("*").order("sharing_type"),
  ]);
  if (rooms.error || beds.error || rates.error)
    throw new Error("Unable to load room data.");
  return { rooms: rooms.data, beds: beds.data, rates: rates.data };
}
export async function activeResidents() {
  const { client } = await requireStaff();
  const { data, error } = await client
    .from("resident_directory")
    .select("*")
    .not("tenancy_id", "is", null)
    .order("name");
  if (error) throw new Error("Unable to load active residents.");
  return data;
}
