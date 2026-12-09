const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");
const { google } = require("googleapis");

const app = express();
const PORT = process.env.PORT || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

const required = [
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_REDIRECT_URI",
  "SESSION_SECRET",
  "YOUTUBE_CHANNEL_ID"
];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error("Missing required environment variables:", missing.join(", "));
  process.exit(1);
}

const DRIVE_FILE_ID = process.env.DRIVE_FILE_ID || "1WolNHiPEGrBkmc4RkVxjxKTUXPr6D_mp";
const CHANNEL_ID = process.env.YOUTUBE_CHANNEL_ID;
const CHANNEL_NAME = process.env.CHANNEL_NAME || "In This Town";
const SKILL_VERSION = process.env.SKILL_VERSION || "V2.5 MASTER";

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

if (IS_PROD) app.set("trust proxy", 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"]
    }
  }
}));

app.use(session({
  name: "itt.sid",
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 6
  }
}));

app.use(express.static("public"));
app.use("/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }));
app.use("/api", rateLimit({ windowMs: 15 * 60 * 1000, limit: 60 }));

function getUserSafe(req) {
  if (!req.session.user) return null;
  return {
    name: req.session.user.name || "YouTube creator",
    email: req.session.user.email || "",
    picture: req.session.user.picture || ""
  };
}

async function isSubscribed(accessToken) {
  oauth2Client.setCredentials({ access_token: accessToken });
  const youtube = google.youtube({ version: "v3", auth: oauth2Client });

  let pageToken;
  do {
    const response = await youtube.subscriptions.list({
      part: ["snippet"],
      mine: true,
      maxResults: 50,
      pageToken
    });

    const items = response.data.items || [];
    const match = items.some(item =>
      item.snippet &&
      item.snippet.resourceId &&
      item.snippet.resourceId.kind === "youtube#channel" &&
      item.snippet.resourceId.channelId === CHANNEL_ID
    );
    if (match) return true;
    pageToken = response.data.nextPageToken || undefined;
  } while (pageToken);

  return false;
}

app.get("/api/status", (req, res) => {
  res.json({
    signedIn: Boolean(req.session.user),
    user: getUserSafe(req),
    verified: Boolean(req.session.verified),
    channelName: CHANNEL_NAME,
    skillVersion: SKILL_VERSION
  });
});

app.get("/auth/google", (req, res) => {
  const state = crypto.randomBytes(24).toString("hex");
  req.session.oauthState = state;
  const url = oauth2Client.generateAuthUrl({
    access_type: "online",
    include_granted_scopes: true,
    prompt: "select_account",
    scope: [
      "openid",
      "email",
      "profile",
      "https://www.googleapis.com/auth/youtube.readonly"
    ],
    state
  });
  res.redirect(url);
});

app.get("/auth/google/callback", async (req, res) => {
  try {
    if (!req.query.state || req.query.state !== req.session.oauthState) {
      return res.status(400).send("Login expired or invalid. Please go back and try again.");
    }
    delete req.session.oauthState;
    if (req.query.error) return res.redirect("/?login=cancelled");

    const { tokens } = await oauth2Client.getToken(String(req.query.code || ""));
    if (!tokens.access_token) throw new Error("Google did not return an access token.");

    oauth2Client.setCredentials(tokens);
    const oauth2 = google.oauth2({ auth: oauth2Client, version: "v2" });
    const profile = await oauth2.userinfo.get();

    req.session.user = {
      name: profile.data.name || "YouTube creator",
      email: profile.data.email || "",
      picture: profile.data.picture || ""
    };
    req.session.accessToken = tokens.access_token;
    req.session.verified = false;

    const subscribed = await isSubscribed(tokens.access_token);
    req.session.verified = subscribed;
    req.session.checkedAt = Date.now();

    res.redirect(subscribed ? "/?verified=1" : "/?verified=0");
  } catch (error) {
    console.error("OAuth/subscription check failed:", error.message);
    res.redirect("/?error=verification");
  }
});

app.post("/auth/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/"));
});

app.get("/download", (req, res) => {
  if (!req.session.user) return res.redirect("/?login=required");
  if (!req.session.verified) return res.status(403).send("Subscription not verified. Subscribe to the channel, then sign in again.");
  // This is a convenience gate only: a public Google Drive URL can be shared or opened directly.
  const downloadUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(DRIVE_FILE_ID)}`;
  res.redirect(downloadUrl);
});

app.get("/health", (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => console.log(`In This Town website running on port ${PORT}`));
