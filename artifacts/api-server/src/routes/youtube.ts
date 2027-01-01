import { createCipheriv, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Router, type IRouter } from "express";

const router: IRouter = Router();
const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const YOUTUBE_READONLY_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
const STATE_TTL_MS = 10 * 60 * 1000;
const pendingStates = new Map<string, number>();

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not configured.`);
  return value;
}

function tokenEncryptionKey(): Buffer {
  const value = requiredEnv("YOUTUBE_TOKEN_ENCRYPTION_KEY");
  if (!/^[a-f0-9]{64}$/i.test(value)) {
    throw new Error("YOUTUBE_TOKEN_ENCRYPTION_KEY must be 64 hexadecimal characters (32 bytes).");
  }
  return Buffer.from(value, "hex");
}

function pruneExpiredStates(now = Date.now()): void {
  for (const [state, createdAt] of pendingStates) {
    if (now - createdAt > STATE_TTL_MS) pendingStates.delete(state);
  }
}

async function saveEncryptedRefreshToken(refreshToken: string): Promise<void> {
  const key = tokenEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(refreshToken, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const directory = path.join(process.cwd(), ".data");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const filePath = path.join(directory, "youtube-oauth-token.enc.json");
  await writeFile(
    filePath,
    JSON.stringify({
      version: 1,
      algorithm: "aes-256-gcm",
      iv: iv.toString("base64"),
      authTag: authTag.toString("base64"),
      ciphertext: ciphertext.toString("base64"),
    }),
    { encoding: "utf8", mode: 0o600 },
  );
}

router.get("/youtube/oauth/start", (req, res): void => {
  try {
    const clientId = requiredEnv("YOUTUBE_CLIENT_ID");
    const redirectUri = requiredEnv("YOUTUBE_REDIRECT_URI");
    const state = randomBytes(32).toString("hex");
    pruneExpiredStates();
    pendingStates.set(state, Date.now());

    const authorizationUrl = new URL(GOOGLE_AUTH_URL);
    authorizationUrl.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: YOUTUBE_READONLY_SCOPE,
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
    }).toString();

    res.redirect(302, authorizationUrl.toString());
  } catch (error) {
    req.log.error({ err: error }, "[YouTube OAuth] Could not start authorization");
    res.status(503).json({
      error: error instanceof Error ? error.message : "YouTube authorization is not configured.",
    });
  }
});

router.get("/youtube/oauth/callback", async (req, res): Promise<void> => {
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const providerError = typeof req.query.error === "string" ? req.query.error : "";

  if (providerError) {
    res.status(400).send("Google authorization was cancelled or denied. You can close this tab.");
    return;
  }

  pruneExpiredStates();
  const createdAt = pendingStates.get(state);
  if (!state || !createdAt || Date.now() - createdAt > STATE_TTL_MS) {
    res.status(400).send("The authorization session expired or was invalid. Start again from Signal.");
    return;
  }
  pendingStates.delete(state);

  if (!code) {
    res.status(400).send("Google did not return an authorization code. Start again from Signal.");
    return;
  }

  try {
    const clientId = requiredEnv("YOUTUBE_CLIENT_ID");
    const clientSecret = requiredEnv("YOUTUBE_CLIENT_SECRET");
    const redirectUri = requiredEnv("YOUTUBE_REDIRECT_URI");
    const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const tokenData: unknown = await tokenResponse.json();
    if (!tokenResponse.ok || typeof tokenData !== "object" || tokenData === null) {
      req.log.error({ status: tokenResponse.status }, "[YouTube OAuth] Token exchange failed");
      res.status(502).send("Google token exchange failed. Check the Signal server logs and OAuth configuration.");
      return;
    }

    const refreshToken = (tokenData as { refresh_token?: unknown }).refresh_token;
    if (typeof refreshToken !== "string" || !refreshToken) {
      res.status(502).send("Google did not issue a refresh token. Revoke Signal access in your Google Account and try again.");
      return;
    }

    await saveEncryptedRefreshToken(refreshToken);
    res.status(200).send("YouTube is connected to Signal. You can close this tab and return to Signal.");
  } catch (error) {
    req.log.error({ err: error }, "[YouTube OAuth] Callback failed");
    res.status(503).send("Signal could not securely save the YouTube connection. Check server configuration and try again.");
  }
});

export default router;
