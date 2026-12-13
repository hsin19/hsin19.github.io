import type { AuthMode } from "./contracts.ts";
import type { WorkerEnv } from "./env.ts";

export interface VerifiedIdentity {
    email: string;
    authMode: AuthMode;
}

export type AuthResult =
    | { ok: true; identity: VerifiedIdentity; }
    | { ok: false; reason: string; };

interface JwtHeader {
    alg?: string;
    kid?: string;
}

interface JwtPayload {
    aud?: string | string[];
    iss?: string;
    email?: string;
    sub?: string;
    exp?: number;
    nbf?: number;
}

interface AccessJwk extends JsonWebKey {
    kid?: string;
}

interface JwksResponse {
    keys?: AccessJwk[];
}

interface CachedJwks {
    keys: AccessJwk[];
    fetchedAt: number;
    expiresAt: number;
}

const JWKS_TTL_MS = 5 * 60 * 1000;
const JWKS_REFRESH_COOLDOWN_MS = 30 * 1000;
const JWKS_TIMEOUT_MS = 8_000;
const CLOCK_SKEW_SECONDS = 60;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

const jwksCache = new Map<string, CachedJwks>();
const jwksInFlight = new Map<string, Promise<AccessJwk[]>>();

export function clearJwksCache(): void {
    jwksCache.clear();
    jwksInFlight.clear();
}

function normalizeTeamDomain(raw: string): string {
    return raw.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
}

function decodeBase64Url(input: string): Uint8Array<ArrayBuffer> | null {
    if (!BASE64URL_PATTERN.test(input)) return null;
    const padded = input.replace(/-/g, "+").replace(/_/g, "/")
        + "=".repeat((4 - (input.length % 4)) % 4);
    try {
        const binary = atob(padded);
        const buffer = new ArrayBuffer(binary.length);
        const bytes = new Uint8Array(buffer);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    } catch {
        return null;
    }
}

function decodeJsonSegment<T>(segment: string): T | null {
    const bytes = decodeBase64Url(segment);
    if (!bytes) return null;
    try {
        const text = new TextDecoder().decode(bytes);
        return JSON.parse(text) as T;
    } catch {
        return null;
    }
}

async function fetchJwks(
    teamDomain: string,
    fetchImpl: typeof fetch,
    forceRefresh: boolean,
    nowMs: number,
): Promise<AccessJwk[]> {
    const cached = jwksCache.get(teamDomain);
    if (cached) {
        if (!forceRefresh && cached.expiresAt > nowMs) {
            return cached.keys;
        }
        // Prevent unknown-kid cache-busting from triggering an outbound fetch on every request.
        if (forceRefresh && nowMs - cached.fetchedAt < JWKS_REFRESH_COOLDOWN_MS) {
            return cached.keys;
        }
    }

    const existing = jwksInFlight.get(teamDomain);
    if (existing) return existing;

    const promise = (async () => {
        const response = await fetchImpl(`https://${teamDomain}/cdn-cgi/access/certs`, {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(JWKS_TIMEOUT_MS),
        });
        if (!response.ok) {
            throw new Error(`JWKS fetch failed (${response.status})`);
        }
        const body = (await response.json()) as JwksResponse;
        const keys = Array.isArray(body.keys) ? body.keys : [];
        jwksCache.set(teamDomain, { keys, fetchedAt: nowMs, expiresAt: nowMs + JWKS_TTL_MS });
        return keys;
    })();

    jwksInFlight.set(teamDomain, promise);
    try {
        return await promise;
    } finally {
        jwksInFlight.delete(teamDomain);
    }
}

function matchesAudience(aud: string | string[] | undefined, expected: string): boolean {
    if (typeof aud === "string") return aud === expected;
    if (Array.isArray(aud)) return aud.includes(expected);
    return false;
}

function isLocalhostRequest(request: Request): boolean {
    try {
        const { hostname } = new URL(request.url);
        return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
    } catch {
        return false;
    }
}

export async function verifyAccessRequest(
    request: Request,
    env: WorkerEnv,
    options?: { fetchImpl?: typeof fetch; nowSeconds?: number; },
): Promise<AuthResult> {
    if (env.DEV_AUTH_BYPASS === "true" && isLocalhostRequest(request)) {
        return {
            ok: true,
            identity: {
                email: env.DEV_AUTH_EMAIL?.trim() || "dev@local",
                authMode: "dev-bypass",
            },
        };
    }

    const rawDomain = env.CF_ACCESS_TEAM_DOMAIN?.trim();
    const expectedAud = env.CF_ACCESS_AUD?.trim();
    if (!rawDomain || !expectedAud) {
        return { ok: false, reason: "Cloudflare Access is not configured on this worker" };
    }

    const token = request.headers.get("Cf-Access-Jwt-Assertion")?.trim();
    if (!token) {
        return { ok: false, reason: "Missing Cf-Access-Jwt-Assertion header" };
    }

    const parts = token.split(".");
    if (parts.length !== 3) {
        return { ok: false, reason: "Malformed Access JWT" };
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts as [string, string, string];
    const header = decodeJsonSegment<JwtHeader>(encodedHeader);
    const payload = decodeJsonSegment<JwtPayload>(encodedPayload);
    if (!header || !payload) {
        return { ok: false, reason: "Invalid JWT encoding" };
    }

    if (header.alg !== "RS256" || typeof header.kid !== "string" || header.kid.length === 0) {
        return { ok: false, reason: "Unsupported JWT algorithm or missing kid" };
    }

    const signature = decodeBase64Url(encodedSignature);
    if (!signature) {
        return { ok: false, reason: "Invalid JWT signature encoding" };
    }

    const teamDomain = normalizeTeamDomain(rawDomain);
    const expectedIssuer = `https://${teamDomain}`;
    const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
    const nowMs = nowSeconds * 1000;

    if (payload.iss !== expectedIssuer) {
        return { ok: false, reason: "JWT issuer mismatch" };
    }
    if (!matchesAudience(payload.aud, expectedAud)) {
        return { ok: false, reason: "JWT audience mismatch" };
    }
    if (typeof payload.exp !== "number" || payload.exp <= nowSeconds - CLOCK_SKEW_SECONDS) {
        return { ok: false, reason: "JWT expired" };
    }
    if (payload.nbf !== undefined && (typeof payload.nbf !== "number" || payload.nbf > nowSeconds + CLOCK_SKEW_SECONDS)) {
        return { ok: false, reason: "JWT not yet valid" };
    }

    const fetchImpl = options?.fetchImpl ?? fetch;
    let keys: AccessJwk[];
    try {
        keys = await fetchJwks(teamDomain, fetchImpl, false, nowMs);
    } catch (error) {
        return { ok: false, reason: String(error) };
    }

    let jwk = keys.find(key => key.kid === header.kid);
    if (!jwk) {
        try {
            keys = await fetchJwks(teamDomain, fetchImpl, true, nowMs);
        } catch (error) {
            return { ok: false, reason: String(error) };
        }
        jwk = keys.find(key => key.kid === header.kid);
    }

    if (!jwk) {
        return { ok: false, reason: "Signing key not found in Access JWKS" };
    }

    try {
        const key = await crypto.subtle.importKey(
            "jwk",
            jwk,
            { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
            false,
            ["verify"],
        );
        const signingInput = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);
        const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, signingInput);
        if (!valid) {
            return { ok: false, reason: "Invalid JWT signature" };
        }
    } catch {
        return { ok: false, reason: "JWT signature verification error" };
    }

    const email = payload.email?.trim() || payload.sub?.trim();
    if (!email) {
        return { ok: false, reason: "JWT missing subject identity" };
    }

    return {
        ok: true,
        identity: {
            email,
            authMode: "cloudflare-access",
        },
    };
}
