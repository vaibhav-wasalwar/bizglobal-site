import { createHash, createHmac } from "node:crypto";

/* Private Cloudflare R2 bucket (S3-compatible), signed with AWS Signature V4. Files are only ever read by our server. */

const sha = (d: string | Uint8Array) => createHash("sha256").update(d).digest("hex");
const hmac = (k: string | Buffer, d: string) => createHmac("sha256", k).update(d).digest();

export function r2Config() {
  const account = process.env.R2_ACCOUNT_ID?.trim(), accessKey = process.env.R2_ACCESS_KEY?.trim();
  const secret = process.env.R2_SECRET?.trim(), bucket = process.env.R2_BUCKET?.trim();
  return account && accessKey && secret && bucket ? { host: `${account}.r2.cloudflarestorage.com`, accessKey, secret, bucket } : null;
}

/** Headers for a signed S3 request. `path` must already be URL-safe (our keys are only letters, digits, - and /). */
export function signS3(o: { method: string; host: string; path: string; region: string; accessKey: string; secret: string; body?: Uint8Array; headers?: Record<string, string>; now?: Date }) {
  const stamp = (o.now ?? new Date()).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = stamp.slice(0, 8), bodyHash = sha(o.body ?? "");
  const headers: Record<string, string> = { ...o.headers, host: o.host, "x-amz-content-sha256": bodyHash, "x-amz-date": stamp };
  const names = Object.keys(headers).sort();
  const canonical = [o.method, o.path, "", ...names.map((k) => `${k}:${headers[k]}`), "", names.join(";"), bodyHash].join("\n");
  const scope = `${day}/${o.region}/s3/aws4_request`;
  const key = hmac(hmac(hmac(hmac(`AWS4${o.secret}`, day), o.region), "s3"), "aws4_request");
  const signature = hmac(key, ["AWS4-HMAC-SHA256", stamp, scope, sha(canonical)].join("\n")).toString("hex");
  return { ...headers, host: o.host, authorization: `AWS4-HMAC-SHA256 Credential=${o.accessKey}/${scope},SignedHeaders=${names.join(";")},Signature=${signature}` };
}

async function r2(method: "GET" | "PUT" | "DELETE", key: string, body?: Uint8Array) {
  const c = r2Config();
  if (!c) throw new Error("R2 storage is not configured");
  const path = `/${c.bucket}/${key}`;
  const { host: _host, ...headers } = signS3({ method, host: c.host, path, region: "auto", accessKey: c.accessKey, secret: c.secret, body });
  const res = await fetch(`https://${c.host}${path}`, { method, headers, body: body as BodyInit | undefined, cache: "no-store" });
  if (!res.ok && !(method === "DELETE" && res.status === 404)) throw new Error(`R2 ${method} failed (${res.status})`);
  return res;
}

export const r2Put = async (key: string, data: Uint8Array) => { await r2("PUT", key, data); };
export const r2Get = async (key: string) => new Uint8Array(await (await r2("GET", key)).arrayBuffer());
export const r2Delete = async (key: string) => { await r2("DELETE", key); };
