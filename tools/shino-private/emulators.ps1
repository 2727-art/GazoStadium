param([string]$FirebaseCli)
$ErrorActionPreference = "Stop"
Push-Location -LiteralPath (Join-Path $PSScriptRoot "../..")
try {
    # v2 in single-worker mode asks for all legacy function secrets at startup.
    # Deliberately invalid local placeholders prevent any Secret Manager lookup.
    $localSecrets = Join-Path (Get-Location) "functions/.secret.local"
    $placeholders = @(
        "CLOUDFLARE_TURN_KEY_ID=disabled"
        "CLOUDFLARE_TURN_API_TOKEN=disabled"
        "P2P_DIAGNOSTIC_HMAC_SECRET=demo-only-p2p-diagnostics-local-key-do-not-use"
        "DOLLMASTER_ACHIEVEMENT_CODE=disabled"
    ) -join [Environment]::NewLine
    if (Test-Path -LiteralPath $localSecrets) {
        if ([IO.File]::ReadAllText($localSecrets).Trim() -ne $placeholders) {
            throw "Existing local secrets were left untouched. Use a separate demo worktree."
        }
    } else {
        New-Item -Path $localSecrets -ItemType File -Value $placeholders | Out-Null
    }
    if (!(Test-Path -LiteralPath 'functions/node_modules/firebase-functions')) {
        npm.cmd ci --prefix functions --ignore-scripts --no-audit --no-fund --prefer-offline
        if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }
    }
    $env:CI = 'true'
    $env:FIREBASE_CLI_DISABLE_UPDATE_CHECK = 'true'
    $options = @('emulators:start','--only','auth,functions,database,firestore','--project','demo-gazostadium',
        '--non-interactive','--inspect-functions=9230')
    if ($FirebaseCli) {
        node $FirebaseCli @options
    } else {
        npx.cmd --yes firebase-tools@15.36.0 @options
    }
    if ($LASTEXITCODE -ne 0) { throw "Local emulators stopped" }
} finally {
    Pop-Location
}
