import "server-only";
import { headers } from "next/headers";
/** The client IP from the single header the deployment proxy overwrites, matching student sign-in. */
export async function requestIp() {
  const header = process.env.TRUSTED_IP_HEADER;
  return header ? (await headers()).get(header) || "unknown" : "unconfigured";
}
