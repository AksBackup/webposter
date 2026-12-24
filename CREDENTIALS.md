# How to get every credential

Put server-side values in `apps/web/.env.local` (the web app) and in the repo-root `.env` (the worker). On Render, put them all in the `social-poster-env` environment group. Never commit them to GitHub.

Redirect URIs below use `http://localhost:3000` for local runs. After you deploy, add the same paths on your Render domain (`https://YOUR-SERVICE.onrender.com`) and set the `*_REDIRECT_URI` variables to match **exactly** (scheme, host, path, no trailing slash).

| Variable | Where it comes from |
|---|---|
| `NEXT_PUBLIC_FIREBASE_*` | 1. Firebase |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | 1. Firebase |
| `ALLOWED_EMAILS` | You: comma-separated Google emails allowed to log in |
| `TOKEN_ENC_KEY` | 2. Encryption key |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | 3. Google Cloud (YouTube + Drive) |
| `DRIVE_LIBRARY_FOLDER_ID`, `DRIVE_USED_FOLDER_ID` | 4. Drive folders |
| `META_APP_ID`, `META_APP_SECRET`, `META_REDIRECT_URI` | 5. Meta (Facebook + Instagram) |
| `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_REDIRECT_URI`, `REDDIT_USER_AGENT` | 6. Reddit |
| `GEMINI_API_KEY` | 7. AI video (Veo) |
| `X_CLIENT_ID`, `X_CLIENT_SECRET`, `X_REDIRECT_URI` | 8. X (optional, needs a paid plan) |

---

## 1. Firebase (login + database)

1. Go to console.firebase.google.com, **Add project**.
2. **Build, Authentication, Get started, Sign-in method**: enable **Google**.
3. **Authentication, Settings, Authorized domains**: add `localhost` and your Render domain.
4. **Build, Firestore Database, Create database** (production mode, pick a region near you).
5. **Project settings (gear), General, Your apps**: click the `</>` web icon, register the app, and copy `apiKey`, `authDomain`, `projectId`, `appId` into the four `NEXT_PUBLIC_FIREBASE_*` variables.
6. **Project settings, Service accounts, Generate new private key**: a JSON file downloads. Paste the whole file, collapsed to one line, into `FIREBASE_SERVICE_ACCOUNT_JSON`.
7. Deploy the rules and indexes in this repo: `firebase deploy --only firestore:rules,firestore:indexes`.

## 2. Encryption key (`TOKEN_ENC_KEY`)

Run `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` and paste the output. It encrypts the tokens of your connected accounts. Back it up: if you lose it you must reconnect every account.

## 3. Google Cloud: YouTube + Drive

1. console.cloud.google.com, select the same project as Firebase (or create one).
2. **APIs & Services, Library**: enable **YouTube Data API v3** and **Google Drive API**.
3. **APIs & Services, OAuth consent screen** (Google Auth platform): User type **External**. Fill app name and your email. Add scopes `.../auth/youtube.upload`, `.../auth/youtube.readonly` and `.../auth/drive`.
4. **Important: publishing status.** While the app is in **Testing**, Google expires refresh tokens after **7 days**, so your YouTube channels and Drive would disconnect every week. Click **Publish app** to move it to **In production**. For personal use you can leave it unverified: you will see an "unverified app" screen when connecting (click Advanced, then continue) and are limited to 100 users.
5. **Credentials, Create credentials, OAuth client ID**, type **Web application**. Add authorized redirect URI `http://localhost:3000/api/accounts/youtube/callback` (and the Render one). Copy the **Client ID** and **Client secret** into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Set `GOOGLE_REDIRECT_URI` to the same URI.
6. **YouTube upload lock:** uploads from a new, unaudited API project are forced to **private**. Submit the **YouTube API Services audit / quota extension** form (search "YouTube API Services Audit and Quota Extension Form"). The default quota is 10,000 units per day and an upload costs about 1,600, so around 6 uploads per day for the whole project.
7. Connect each channel from the **Accounts** page, signing in with the Google account that owns it. For a brand account, pick the channel in the chooser.

## 4. Drive folders

1. In Google Drive create two folders, for example `Library` and `Used`.
2. Open each folder. The URL is `https://drive.google.com/drive/folders/THIS_PART`. Copy that part into `DRIVE_LIBRARY_FOLDER_ID` and `DRIVE_USED_FOLDER_ID`.
3. In the app open **Library** and click **Connect Google Drive**. The app then acts as you, so no sharing is needed.
   - Fallback without connecting: share both folders with the `client_email` from the service account JSON as **Editor**. This mode cannot upload (so AI-generated videos need the connected mode).

## 5. Meta: Facebook Pages + Instagram

You need, per brand: a **Facebook Page**, and an **Instagram Business or Creator** account linked to that Page (Instagram app, Settings, Account type, then Settings, Linked accounts / Page).

1. developers.facebook.com, **My Apps, Create App**. Choose the **Business** type (use case: Other / Business). Name it.
2. **App settings, Basic**: copy **App ID** to `META_APP_ID` and **App secret** (Show) to `META_APP_SECRET`. Add your site domain under App domains when you deploy.
3. **Add product, Facebook Login for Business** (or Facebook Login), then in its settings add **Valid OAuth Redirect URI**: `http://localhost:3000/api/accounts/meta/callback` (and the Render one). Set `META_REDIRECT_URI` to the same.
4. **Roles**: your own Facebook account is the app admin. Add any teammates who connect accounts as Developers or Testers.
5. While the app is in **Development mode**, people with a role on the app can connect their own Pages and Instagram accounts and publish, with no App Review. That is enough for internal use. Only switch to Live mode, with App Review for `instagram_content_publish`, `pages_manage_posts` and the other scopes, if people without a role need to connect.
6. Connect from **Accounts, Connect Facebook + Instagram**. In the Facebook dialog, tick every Page and the linked Instagram accounts you want. Each Page and each linked Instagram account appears as its own account.
7. Check the current Graph API version at developers.facebook.com/docs/graph-api/changelog and set `META_GRAPH_VERSION` if `v23.0` has been retired.

Limits to know: Instagram API publishing is capped at about 50 posts per 24 hours per account, Reels must be vertical video, and new or low-activity accounts are more likely to be flagged by automation. Warm accounts up with normal use first.

## 6. Reddit

1. Log in as the Reddit account that will own the app, then go to reddit.com/prefs/apps (**create another app**).
2. Choose type **web app**. Name it. Set **redirect uri** to `http://localhost:3000/api/accounts/reddit/callback` (and the Render one).
3. After creating it: the **client ID** is the short string under the app name (below "web app"), and the **secret** is shown as `secret`. Put them in `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET`. Set `REDDIT_REDIRECT_URI` to the same redirect.
4. `REDDIT_USER_AGENT` must be unique and descriptive, in this form: `web:social-poster:1.0 (by /u/YOUR_REDDIT_USERNAME)`. Generic user agents get throttled.
5. **Access:** Reddit now reviews new API access requests under its Responsible Builder Policy. If creating the app is blocked or returns errors, follow Reddit's current API access request instructions (search "Reddit Responsible Builder Policy API access request") and describe it as a personal, low-volume posting tool.
6. Connect from **Accounts, Connect Reddit**. Each Reddit account is a separate connection: log out and in as the other account first, or use a private window.

Rules to respect: most subreddits restrict self-promotion (a common guideline is that most of your activity should not be your own content), some require flair, and spam filters are strict on new accounts. The app posts **links or text**, not native video uploads. By default the Reddit post links to the YouTube upload of the same video.

## 7. AI video: Google Veo (Gemini API)

1. aistudio.google.com, **Get API key, Create API key**. Put it in `GEMINI_API_KEY`.
2. Veo video generation is a paid feature: enable billing on the key's Google Cloud project and check current pricing at ai.google.dev/gemini-api/docs/pricing.
3. Check the current model name at ai.google.dev/gemini-api/docs/video and set `VEO_MODEL` if needed.
4. Runway and Kling adapters are not written yet. When you want them, get a key from dev.runwayml.com or klingai.com's developer portal and fill in the adapter in `packages/core/src/ai/index.ts`.

Generated videos can carry realistic synthetic imagery. Keep the **AI-generated** switch on when scheduling them, since YouTube and Meta both ask creators to disclose that.

## 8. X (optional, needs a paid API plan)

The X module is fully built and switched on. It stays idle until you add these three values, and the **Connect X** button shows a clear message until then.

1. Buy an X API plan that allows posting (check the current plans and prices at developer.x.com, since they change). The free tier is not suitable.
2. developer.x.com, **Developer Portal**, create a **Project** and an **App** inside it.
3. Open the app, **User authentication settings, Set up**:
   - App permissions: **Read and write**
   - Type of App: **Web App, Automated App or Bot** (a confidential client)
   - Callback URI: `http://localhost:3000/api/accounts/x/callback` (and your Render one)
   - Website URL: any URL you own
4. Save. X shows the **OAuth 2.0 Client ID** and **Client Secret** once. Copy them into `X_CLIENT_ID` and `X_CLIENT_SECRET`. Set `X_REDIRECT_URI` to the same callback.
5. Restart the web app and worker, then click **Connect X** on the Accounts page and sign in as each X account you want to add.

Notes: X refresh tokens are single-use, and the app saves each new one automatically. Videos are limited by X (length and size depend on the account type), and posts are capped at 280 characters, so long captions are cut. Use the "OAuth 2.0" Client ID, not the older "API Key" and "API Key Secret".

---

## Quick checklist

- [ ] Firebase project, Google sign-in enabled, Firestore created, rules and indexes deployed
- [ ] `ALLOWED_EMAILS` set to your own emails
- [ ] `TOKEN_ENC_KEY` generated and backed up
- [ ] Google OAuth client created, consent screen **published to production**, redirect URI added
- [ ] YouTube audit form submitted
- [ ] Drive connected from the Library page, two folder IDs set
- [ ] Meta app created, redirect URI added, Pages and linked Instagram accounts ready
- [ ] Reddit app created
- [ ] Gemini key with billing (only if you want AI video)
- [ ] X app and OAuth 2.0 client (only after you buy a plan)
