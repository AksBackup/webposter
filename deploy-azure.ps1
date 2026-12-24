<#
  Deploys Social Poster to Azure App Service (Linux container, one app running website + worker).

  First deploy:   .\deploy-azure.ps1 -Name sposter42
  Update later:   .\deploy-azure.ps1 -Name sposter42 -Update

  -Name must be lowercase letters and digits only, 3-18 chars, and globally unique on Azure.
  Reads your secrets from the repo-root .env file. Needs the Azure CLI and `az login` done once.
#>
#Requires -Version 7.0
param(
  [Parameter(Mandatory = $true)][ValidatePattern('^[a-z0-9]{3,18}$')][string]$Name,
  [string]$Location = "centralindia",
  [string]$Sku = "B1",
  [string]$EnvFile = ".env",
  [switch]$Update
)
$ErrorActionPreference = "Stop"
function Invoke-Az { & az @args; if ($LASTEXITCODE -ne 0) { throw "az $($args -join ' ') failed" } }

$rg = "$Name-rg"; $acr = "${Name}acr"; $plan = "$Name-plan"; $image = "social-poster:latest"

# ---- read .env ----
if (-not (Test-Path $EnvFile)) { throw "Cannot find $EnvFile. Run this from the project root." }
$envs = [ordered]@{}
foreach ($line in Get-Content $EnvFile) {
  $t = $line.Trim()
  if (-not $t -or $t.StartsWith("#") -or -not $t.Contains("=")) { continue }
  $i = $t.IndexOf("="); $k = $t.Substring(0, $i).Trim(); $v = $t.Substring($i + 1).Trim()
  if ($v.Length -ge 2 -and (($v[0] -eq '"' -and $v[-1] -eq '"') -or ($v[0] -eq "'" -and $v[-1] -eq "'"))) { $v = $v.Substring(1, $v.Length - 2) }
  if ($v) { $envs[$k] = $v }
}
foreach ($need in "NEXT_PUBLIC_FIREBASE_API_KEY","NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN","NEXT_PUBLIC_FIREBASE_PROJECT_ID","NEXT_PUBLIC_FIREBASE_APP_ID","FIREBASE_SERVICE_ACCOUNT_JSON","ALLOWED_EMAILS","TOKEN_ENC_KEY") {
  if (-not $envs.Contains($need)) { throw "$need is missing in $EnvFile" }
}

# ---- build the image inside Azure (no local Docker needed) ----
if (-not $Update) {
  Write-Host "`n[1/6] Resource group and registry" -ForegroundColor Cyan
  Invoke-Az group create -n $rg -l $Location -o none
  Invoke-Az acr create -g $rg -n $acr --sku Basic --admin-enabled true -o none
}
Write-Host "`n[2/6] Building the image in Azure (takes a few minutes)" -ForegroundColor Cyan
$buildArgs = @()
foreach ($k in $envs.Keys) { if ($k.StartsWith("NEXT_PUBLIC_")) { $buildArgs += @("--build-arg", "$k=$($envs[$k])") } }
Invoke-Az acr build -r $acr -t $image @buildArgs .

if (-not $Update) {
  Write-Host "`n[3/6] App Service plan and web app" -ForegroundColor Cyan
  Invoke-Az appservice plan create -g $rg -n $plan --is-linux --sku $Sku -o none
  Invoke-Az webapp create -g $rg -p $plan -n $Name --container-image-name "$acr.azurecr.io/$image" -o none
  $cred = az acr credential show -n $acr -o json | ConvertFrom-Json
  Invoke-Az webapp config container set -g $rg -n $Name --container-image-name "$acr.azurecr.io/$image" `
    --container-registry-url "https://$acr.azurecr.io" --container-registry-user $cred.username --container-registry-password $cred.passwords[0].value -o none
}

$hostName = (az webapp show -g $rg -n $Name --query defaultHostName -o tsv).Trim()
$base = "https://$hostName"

Write-Host "`n[4/6] App settings (secrets)" -ForegroundColor Cyan
$settings = @()
foreach ($k in $envs.Keys) {
  $v = $envs[$k]
  if ($k.EndsWith("_REDIRECT_URI")) { $v = $base + ([uri]$v).AbsolutePath }   # keep the path, swap in the Azure address
  $settings += [pscustomobject]@{ name = $k; value = $v; slotSetting = $false }
}
$settings += [pscustomobject]@{ name = "WEBSITES_PORT"; value = "3000"; slotSetting = $false }
$settings += [pscustomobject]@{ name = "APP_URL"; value = $base; slotSetting = $false }
$settings += [pscustomobject]@{ name = "WEBSITES_CONTAINER_START_TIME_LIMIT"; value = "600"; slotSetting = $false }
$tmp = Join-Path $env:TEMP "sp-settings.json"
$settings | ConvertTo-Json -AsArray | Set-Content -Path $tmp -Encoding utf8
try { Invoke-Az webapp config appsettings set -g $rg -n $Name --settings "@$tmp" -o none } finally { Remove-Item $tmp -Force }

Write-Host "`n[5/6] Always On, HTTPS only" -ForegroundColor Cyan
Invoke-Az webapp config set -g $rg -n $Name --always-on true --http20-enabled true --min-tls-version 1.2 --ftps-state Disabled -o none
Invoke-Az webapp update -g $rg -n $Name --https-only true -o none

Write-Host "`n[6/6] Restarting" -ForegroundColor Cyan
Invoke-Az webapp restart -g $rg -n $Name -o none

Write-Host "`nDone. Your app: $base" -ForegroundColor Green
Write-Host "Add these exact addresses in each platform's settings (see AZURE_DEPLOY.md, step 4):"
foreach ($k in $envs.Keys) { if ($k.EndsWith("_REDIRECT_URI")) { Write-Host ("  {0,-22} {1}" -f $k, ($base + ([uri]$envs[$k]).AbsolutePath)) } }
Write-Host "  Firebase authorized domain:  $hostName"
Write-Host "  Meta app domain:             $hostName"
Write-Host "`nWatch logs:  az webapp log tail -g $rg -n $Name"
