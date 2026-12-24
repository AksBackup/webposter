# Social Poster

Internal tool to schedule videos to YouTube, Instagram Reels, Facebook Reels and Reddit, with AI video generation (Veo). X is stubbed until you buy an API plan.
Next.js dashboard + Node worker on Render, Firestore database, Firebase login (allowlist), Google Drive video library.

```
apps/web      Next.js dashboard and API (Firebase Auth, allowlist check on every request)
apps/worker   Polls Firestore every 30s, publishes due posts, enforces limits, refreshes metrics
packages/core Shared: Firestore, AES-GCM token encryption, Drive helpers, posting policy, publishers, AI provider interface
```

## Features
- **Login:** Google through Firebase, limited to `ALLOWED_EMAILS`. Every API call verifies the token; Firestore rules deny all browser access.
- **Library:** Google Drive Library and Used folders. Connect Drive once, upload from the browser, sync, delete, move back to the library to reuse.
- **Accounts:** many per platform. YouTube channels, Facebook Pages and Instagram accounts (one Facebook login adds all of them), Reddit accounts, X accounts. Tokens are encrypted at rest.
- **Scheduling:** one video to several accounts, optional random spacing between accounts, per-account daily cap and minimum gap, retries, a Retry button, duplicate protection.
- **Auto-queue:** rules such as "09:00 and 18:00 daily, post the oldest unused video to these accounts". Skips stale slots if the worker was offline.
- **Used videos:** after an uploading post succeeds the video is marked used and its Drive file moves to Used. Reddit link posts do not consume the video.
- **AI videos:** the Generate page creates videos with Veo (Gemini API) straight into the library, marked AI-generated.
- **Analytics:** views and engagement by platform and top videos, refreshed every 6 hours. Reddit has no view counts.
- **Safety:** policy limits sit below platform limits, and a banner warns when the worker is not running.

## Known limits
- Runway and Kling adapters are empty slots (`packages/core/src/ai/index.ts`).
- **The Instagram, Facebook, Reddit, X and Veo code was written from the platforms' documentation but has not been run against live accounts.** Expect to fix small API details on first real use, one platform at a time, and test each with a private or throwaway post first.
- Reddit gets link or text posts, not native video.
- Instagram and Facebook Reels need vertical video.

## Setup
Everything you need to obtain is explained step by step in **CREDENTIALS.md**. For Facebook and Instagram, follow the detailed **META_SETUP.md**. Then:
1. `firebase deploy --only firestore:rules,firestore:indexes`
2. Web app env vars go in `apps/web/.env.local`; worker env vars in the repo-root `.env`.
3. `npm install`, then `npm run dev:web` and `npm run dev:worker` (separate terminals). The worker reads the repo-root `.env` by itself.
   `npm run start:web` only works after `npm run build:web`; for local use stick to the `dev:` commands.

## Deploy on Azure
See **AZURE_DEPLOY.md** (one script: `deploy-azure.ps1`).

## Deploy on Render
Two options. **A)** `render.yaml`: a web service plus a background worker. **B)** `render.single.yaml`: one Starter web service that runs both (start command `npm run start:all`). Either way, use the build command `npm install --include=dev && npm run build:web`.

Push to GitHub, then New, Blueprint, pick the repo (`render.yaml`). Create an environment group named `social-poster-env` with every variable from `.env.example`, and set `GOOGLE_REDIRECT_URI` to the deployed callback URL. Two services start: web and worker. Run exactly one worker instance.

## Limits and policy notes
Defaults live in `packages/core/src/policy.ts` and sit below platform hard limits (YouTube quota: roughly 6 uploads/day per Google project; Instagram API: about 50 posts/day per account). Check each platform's current docs before raising them. Do not post identical content across many accounts, since that can be treated as spam. Use unique titles and captions per account and keep the AI-generated toggle accurate.
