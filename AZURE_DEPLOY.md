# Deploy Social Poster on Azure

One Azure App Service (Linux container) runs both the website and the scheduler worker. The image is built inside Azure, so you do not need Docker on your PC.

Cost (check azure.microsoft.com/pricing for current numbers): about 13 USD per month for the B1 plan plus about 5 USD per month for the container registry. **Never use the Free plan**: it sleeps and has no Always On, so scheduled posts would stop.

## 0. Before you start
- An Azure account with a subscription (portal.azure.com). New accounts often get free credit.
- Your app already works locally with `npm run dev:web` and `npm run dev:worker`, and the **root `.env`** is fully filled in. The deploy script reads that file.
- Firestore rules and indexes deployed (see CREDENTIALS.md, section 1).

## 1. Install the Azure CLI (once)
In PowerShell: `winget install -e --id Microsoft.AzureCLI`, then close and reopen PowerShell. Check with `az --version`.

The deploy script needs PowerShell 7: `winget install -e --id Microsoft.PowerShell`, then run the commands below in `pwsh`.

## 2. Log in (once)
```
az login
az account show
```
If you have several subscriptions, choose one with `az account set --subscription "NAME OR ID"`.

## 3. Deploy
In PowerShell, in the project folder (where `deploy-azure.ps1` is):
```
Set-ExecutionPolicy -Scope Process Bypass
.\deploy-azure.ps1 -Name sposter42
```
Replace `sposter42` with your own name: lowercase letters and digits only, 3 to 18 characters, and unique across Azure. The first run takes about 10 minutes (the image build is the slow part).

The script creates a resource group, a container registry, builds the image, creates the plan and the web app, copies all your `.env` values into the app's settings, turns on Always On and HTTPS-only, and prints your app address. It rewrites every `*_REDIRECT_URI` to your Azure address automatically.

If `az` complains about a flag name, your CLI version differs: run the same command with `--help` and send me the error.

## 4. Tell each platform your new address
The script prints the exact list. Your address looks like `https://sposter42-abc123.centralindia-01.azurewebsites.net` (Azure now adds a random part). Add the matching lines, **keeping the localhost ones too**:

| Where | What to add |
|---|---|
| Firebase console, Authentication, Settings, **Authorized domains** | your Azure host name (no https://) |
| Google Cloud, Credentials, your OAuth client, **Authorized redirect URIs** | `<address>/api/accounts/youtube/callback` |
| Meta app, Facebook Login settings, **Valid OAuth Redirect URIs** | `<address>/api/accounts/meta/callback` |
| Meta app, Settings, Basic, **App domains** | your Azure host name |
| Reddit app (reddit.com/prefs/apps), **redirect uri** | `<address>/api/accounts/reddit/callback` (Reddit allows one: edit it, or create a second Reddit app for Azure) |
| X developer app, **Callback URI** | `<address>/api/accounts/x/callback` |

## 5. Check it works
1. Open your address and sign in with Google.
2. The red "worker is not running" banner must not appear (it can take about a minute after a restart).
3. Library, Connect Google Drive. Then connect your accounts again from the Accounts page: tokens saved when you tested locally still work, because the database and encryption key are the same, but connecting once from the live site confirms the redirects.

## 6. Everyday commands
- **Live logs:** `az webapp log tail -g sposter42-rg -n sposter42`
- **Deploy code changes:** `.\deploy-azure.ps1 -Name sposter42 -Update` (rebuilds the image, restarts the app)
- **Change one setting:** edit the root `.env` and run the same update command, or in the Azure portal open the web app, Settings, Environment variables.
- **Stop paying:** delete everything with `az group delete -n sposter42-rg` (this is permanent).

## 7. Troubleshooting
| Problem | Fix |
|---|---|
| Site shows "Application Error" or keeps restarting | `az webapp log tail ...` and read the last lines. A missing variable (for example `FIREBASE_SERVICE_ACCOUNT_JSON`) is the usual cause. |
| Container timeout / "didn't respond to HTTP pings on port" | Setting `WEBSITES_PORT=3000` must exist (the script sets it). Check it in the portal under Environment variables. |
| Google login says the domain is not authorized | Add the Azure host name to Firebase authorized domains (step 4). |
| "redirect URI mismatch" on any platform | The address in that platform must match the `*_REDIRECT_URI` setting exactly, with no trailing slash. |
| The browser shows old behavior after an update | Hard refresh (Ctrl+Shift+R). The update command restarts the app, so the server side is already new. |
| Build fails during `az acr build` | Scroll up for the first red error. Common: a typo in `.env`, or no internet access to Google Fonts during the build. Send me the message. |
| Out of memory | Move up one size: `az appservice plan update -g sposter42-rg -n sposter42-plan --sku B2` |

## Safety notes
- The script sends `.env` values to Azure as app settings, and removes its temporary file afterwards. Keep `.env` out of GitHub and out of zip files you share.
- Only `NEXT_PUBLIC_*` Firebase values are baked into the website bundle, and these are public by design. All other secrets stay on the server.
- Keep exactly one instance of the app running (the default). Scaling out to two instances would run two schedulers.
