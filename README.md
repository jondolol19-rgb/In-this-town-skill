# In This Town — subscriber access website

A Node.js website that lets a visitor sign in with Google, checks whether the signed-in YouTube account subscribes to the configured channel, and unlocks the V2.5 download button.

## Known project settings

- Site name: In This Town
- YouTube channel ID: `UCFzy6REJHqg0mJaFo4McRiQ`
- Channel URL: `https://www.youtube.com/@jondo-f4p`
- Skill version: V2.5 MASTER
- Google Drive file ID: `1WolNHiPEGrBkmc4RkVxjxKTUXPr6D_mp`

## Important limitation

This is a subscriber-checking front door, **not DRM**. Because the Google Drive file is shared as “Anyone with the link”, anyone who obtains the Drive URL can bypass the website and download it. The website hides the download button until verification, but cannot prevent a verified visitor from sharing the public Drive link. For stronger access control, store the ZIP in private object storage and stream it through the server after verification; do not make the storage object public.

## Local run

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Fill in Google OAuth credentials and set `GOOGLE_REDIRECT_URI` to `http://localhost:3000/auth/google/callback`.
4. In Google Cloud, enable **YouTube Data API v3** and configure an OAuth consent screen.
5. Add your Google account as a test user while the OAuth app is in testing.
6. Create an OAuth 2.0 Client ID of type **Web application**. Add `http://localhost:3000` as an Authorized JavaScript origin and `http://localhost:3000/auth/google/callback` as an Authorized redirect URI.
7. Run `npm install` then `npm start`.
8. Open `http://localhost:3000`.

## Deploy to Render

1. Push these source files to your GitHub repository.
2. In Render, choose **New → Web Service**, connect the repository, and use:
   - Build command: `npm install`
   - Start command: `npm start`
3. After Render gives the service a URL, add that exact URL as the OAuth Authorized JavaScript origin.
4. Add `https://YOUR-SERVICE.onrender.com/auth/google/callback` as an OAuth Authorized redirect URI.
5. Set the environment variables from `.env.example` in Render. Set `BASE_URL` and `GOOGLE_REDIRECT_URI` to the real Render URL.
6. Redeploy.

## How the check works

The server requests Google OAuth scopes `openid`, `email`, `profile`, and `youtube.readonly`. It calls YouTube Data API `subscriptions.list` with `mine=true` and checks whether the signed-in account's subscription list contains the configured channel ID.

## Production notes

- Google may require OAuth consent-screen configuration, test-user setup, and verification before general public use of the YouTube read-only scope.
- This starter uses Express's in-memory session store. It is suitable for a simple initial test but sessions are lost on restart and it is not recommended for a high-traffic production site. Add a persistent session store before relying on it for a large public launch.
- Add a privacy policy explaining that Google account identity and subscription status are checked. Do not request or store a user's Google password.
- YouTube API quota limits apply. The code paginates subscription results until it finds the channel or reaches the end.
- Google Drive's public link can be shared separately; this site does not make the ZIP private.
