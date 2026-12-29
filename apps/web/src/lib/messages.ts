import { firstName } from "@/lib/format";

/** How the client hears about a change. Everyone gets an SMS; email is an extra. */
export function clientTold(client: { name: string; email?: string | null }): string {
  const name = firstName(client.name);
  return client.email ? `${name} gets an SMS and an email.` : `${name} gets an SMS.`;
}
