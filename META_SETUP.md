# Connect 10 Instagram accounts and 10 Facebook Pages: full step-by-step

You will never type an Instagram or Facebook password into the app. Meta's official login gives the app a token instead. The whole process is: **prepare the accounts, create one Meta app, connect everything with one Facebook login.**

Menu names in Instagram, Facebook and the Meta developer dashboard change often. If a button is not where this guide says, use the search box in settings and look for the words in **bold**.

Time needed: about 1 hour for the app, plus preparing the accounts (spread this over a few days, see Part 1).

---

## Part 0: Prerequisites

1. **One "manager" Facebook profile.** This profile will administer all 10 Pages and own the Meta app. Use a real, older profile if you can. A brand new profile is more likely to be restricted.
2. Turn on **two-factor authentication** on it: Facebook, Settings, Accounts Center, Password and security, Two-factor authentication.
3. A phone number or email you can access for verification codes.
4. A table like this to track your accounts (one row each):

| # | Instagram username | Facebook Page name | Switched to professional | Linked to Page | Shows in app |
|---|---|---|---|---|---|
| 1 | | | | | |
| ... | | | | | |
| 10 | | | | | |

---

## Part 1: Prepare each Instagram account and Facebook Page

Do this for each of the 10 accounts, **2 or 3 per day**. Logging in to many accounts at once from one phone is a common trigger for security checks. Between accounts, use Instagram normally for a bit.

### 1A. Switch the Instagram account to professional
In the Instagram mobile app, logged in as that account:
1. Profile, then the menu (three lines), then **Settings and activity**.
2. Find **Account type and tools** (search "professional" if you cannot see it).
3. Tap **Switch to professional account**.
4. Choose **Creator** or **Business**. Either works for Reels publishing. Pick a category when asked.
5. Skip optional steps like contact info.

### 1B. Link it to a Facebook Page
Still in the Instagram app, on that account:
1. Profile, **Edit profile**, then **Page** (under "Public business information"), or search settings for **Linked accounts**.
2. Choose **Create new Facebook Page** (or **Connect existing Page** if you already made it).
3. When Instagram asks you to log in to Facebook, **log in as your manager Facebook profile**. This makes the manager the Page's admin.
4. Finish. The Instagram profile should now show the connected Page.

If you prefer to create the Pages on the web first: facebook.com, **Pages, Create new Page**, then connect from Instagram as above.

### 1C. Check the Page admin role
On facebook.com as the manager: open each Page, **Settings, Page access** (or **Page setup, New Pages experience, Page access**). Your manager profile must have **Facebook access with full control**. Tasks-only access is not enough for publishing.

### 1D. Tips that prevent bans
- Use each account normally (post, follow, like) for **1 to 2 weeks** before automating.
- Do not create all 10 Pages in a few minutes. Facebook may block you from creating more Pages temporarily.
- Fill in profile photos and bios. Empty accounts look suspicious.

---

## Part 2: Create your Meta developer account

1. Open **developers.facebook.com** and click **Get Started** (top right).
2. Log in with your **manager Facebook profile**.
3. Accept the Meta Platform Terms.
4. Verify your phone number or email when asked.
5. Choose a role, for example **Developer** or **Other**, and finish the short questions.

You now have a developer account. The dashboard is at developers.facebook.com/apps.

---

## Part 3: Create the app

1. On developers.facebook.com/apps click **Create App**.
2. App name: anything, for example `My Social Poster`. Contact email: yours.
3. **Business portfolio:** you can skip it ("I don't want to connect a business portfolio yet"). If it forces you to pick one, create a new portfolio with your name.
4. **Use case / app type.** Meta's wording changes, so choose the option that gives you **Facebook Login** and access to **Pages** and **Instagram**:
   - If you see use cases: pick **Other**, then app type **Business**. Or pick both **Authenticate and request data from users with Facebook Login** and the Pages / Instagram content-management use cases when they appear.
   - If you see app types: pick **Business**.
5. Click **Create app** and confirm your Facebook password if asked.

---

## Part 4: App settings and credentials

1. Left menu, **App settings, Basic**.
2. Copy the **App ID**. Click **Show** next to **App secret**, enter your password, and copy it.
3. Fill in:
   - **App domains:** `localhost` for now. After you deploy, add your Render domain, for example `your-service.onrender.com`.
   - **Privacy Policy URL:** needed only to switch the app Live, and you do not need Live mode (see Part 7). You can leave it empty.
4. Click **Save changes**.

Keep the secret private. Never put it on GitHub.

---

## Part 5: Add Facebook Login and the permissions

### 5A. Add the product
1. In the dashboard, find **Add product** (or **Use cases** in the new layout) and add **Facebook Login for Business** (or **Facebook Login**).
2. Open its **Settings**.

### 5B. Redirect URIs
Under **Valid OAuth Redirect URIs** add, one per line:
```
http://localhost:3000/api/accounts/meta/callback
https://YOUR-SERVICE.onrender.com/api/accounts/meta/callback
```
(The Render line only after you deploy.) Make sure these switches are on: **Client OAuth login** and **Web OAuth login**. Click **Save changes**.

The redirect URI must match `META_REDIRECT_URI` in your env file exactly: same scheme, host, path, and no trailing slash.

### 5C. Permissions the app asks for
The app requests these when you connect: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `read_insights`, `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights`, `business_management`.

In the new "use case" layout, open your use cases, click **Customize**, and add these permissions to them. In the old layout, they appear under **App Review, Permissions and Features**. You do **not** need to submit them for review while the app is in Development mode and you are an admin, developer, or tester of the app.

---

## Part 6: Put the credentials in your env files

In **both** the root `.env` and `apps/web/.env.local`:
```
META_APP_ID=your app id
META_APP_SECRET=your app secret
META_REDIRECT_URI=http://localhost:3000/api/accounts/meta/callback
META_GRAPH_VERSION=v23.0
```
Check the current Graph API version at developers.facebook.com/docs/graph-api/changelog. If `v23.0` has been retired, use a newer one.

Restart both `npm run dev:web` and `npm run dev:worker`.

---

## Part 7: Stay in Development mode

Leave the app switch at the top of the dashboard on **Development**. While it is in Development mode:
- People who have a role on the app (you as admin, plus any developers or testers you add) can connect their own Pages and Instagram accounts and publish.
- No App Review, Business Verification, or privacy policy is needed.

You would only go **Live** and pass App Review if people with no role on your app needed to connect accounts. For your own 10 accounts, never.

If a teammate will connect accounts: **App roles, Roles, Add People**, add them as **Developer** or **Tester**, and they accept at developers.facebook.com/requests.

---

## Part 8: Connect all 10 Pages and all 10 Instagram accounts

1. Open your app (local: http://localhost:3000), go to **Accounts**.
2. Click **Connect Facebook + Instagram**.
3. In the Facebook screens, signed in as your manager profile:
   - Click **Continue as [your name]**.
   - On the "What Pages do you want to allow" step, choose **Opt in to all current and future Pages**, or tick all 10 Pages.
   - If there is an Instagram step ("Which Instagram accounts do you want to allow"), choose **all 10** as well.
   - If asked about businesses, select the portfolio that owns the Pages.
   - Click **Continue / Save** and approve the permissions.
4. You return to the app's Accounts page and should see **20 rows**: 10 with platform `facebook` (the Page names) and 10 with platform `instagram` (shown as `@username`).

The Facebook login is a one-time step. Connecting again later only refreshes or adds accounts and does not create duplicates.

---

## Part 9: Test before you automate

1. On the **Accounts** page, lower the daily limit of each account to **1** for the test.
2. Upload one short **vertical (9:16) MP4** video to your library.
3. On **Schedule**, choose that video, tick **one Facebook Page and one Instagram account only**, set the time 2 minutes ahead, and schedule.
4. Make sure `npm run dev:worker` is running. Watch the worker terminal.
5. Check the Instagram profile and the Facebook Page for the new Reel. Delete the test posts afterwards.
6. When both work, schedule to the rest, or create an **Auto-queue** rule.

---

## Part 10: Troubleshooting

| What you see | Cause and fix |
|---|---|
| "URL blocked: This redirect failed because the redirect URI is not whitelisted" | The redirect URI in Facebook Login settings does not match `META_REDIRECT_URI` exactly. Fix either one and restart. |
| "Invalid Scopes" or "This app needs at least one supported permission" | A permission is not added to the app. Add it to the use case or permissions list (Part 5C) and try again. |
| The login screen says you do not have access to the app, or the app is not available | You are logged in with a profile that has no role on the app. Log in as the manager (admin) or add the person under App roles. |
| Only some Pages are listed | You picked specific Pages earlier. Go to facebook.com, Settings, **Business integrations**, remove your app, then connect again and choose all Pages. |
| An Instagram account is missing, but its Page is listed | The Instagram account is still personal, or it is not linked to that Page, or it was not ticked in the Instagram step. Fix it (Part 1) and connect again. |
| Account shows **needs reauth**, or error with code 190 | The token was invalidated. This happens if the manager changed their Facebook password, removed the app, or lost the Page admin role. Click **Reconnect** on the Accounts page. |
| Instagram error mentioning video size, ratio, or duration | Reels must be vertical video (9:16), MP4/H.264 with AAC audio, and within Instagram's current length limit. Re-encode and retry. |
| "(#10) Application does not have permission" or permission errors on publish | The manager lacks full control of that Page (Part 1C), or the permission was not granted in the dialog. Fix the role, then reconnect. |
| Instagram says the account is restricted or action blocked | The account was flagged. Stop posting from it for several days, log in normally on a phone, and lower its daily cap. |
| Everything connects, but nothing posts | The worker is not running. Check for the red banner in the app, and check the worker terminal. |

If a message is not in this table, copy the exact text from the app or worker log and send it to me.

---

## Part 11: Limits and safety rules

- Instagram allows about **50 API posts per 24 hours per account**. This app defaults to far less (3 per account per day), which is safer.
- Never publish identical captions on all 10 accounts. Use the Schedule option **Spread across accounts** and vary the text.
- Page tokens are long-lived and do not expire on their own, but they become invalid when the manager changes the password, removes the app, or stops being a Page admin. You will see "needs reauth" if that happens.
- Protect the manager Facebook profile: it controls every Page. Keep two-factor authentication on and do not share the password.
- Facebook and Instagram may ask you to verify identity when many accounts are managed from one profile. That is normal. Complete the check.
- Do not use tools that ask for Instagram passwords. They violate Meta's rules and often get accounts banned.

---

## Final checklist

- [ ] Manager Facebook profile with two-factor authentication
- [ ] 10 Instagram accounts switched to Creator or Business
- [ ] 10 Facebook Pages, each linked to its Instagram account
- [ ] Manager has full control of every Page
- [ ] Meta developer account created
- [ ] App created (Business type), App ID and secret copied
- [ ] Facebook Login added, redirect URI saved
- [ ] Env files filled in, app and worker restarted
- [ ] Connected from the Accounts page and saw 20 accounts
- [ ] Test Reel posted and deleted on one Instagram and one Facebook Page
