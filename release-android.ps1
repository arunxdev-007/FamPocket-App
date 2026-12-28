param([Parameter(Mandatory=$true)][string]$Origin)
$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
function Assert-Exit {if($LASTEXITCODE -ne 0){throw "Release step failed ($LASTEXITCODE)"}}
if($Origin -cnotmatch '^https://[a-z0-9-]+\.onrender\.com$'){throw 'Use the exact deployed HTTPS origin'}
node audit/remote.mjs $Origin
Assert-Exit
foreach($key in 'FP_STORE_FILE','FP_STORE_PASSWORD','FP_KEY_ALIAS','FP_KEY_PASSWORD','JAVA_HOME','ANDROID_HOME'){
 if(-not [Environment]::GetEnvironmentVariable($key)){throw "Missing $key"}
}
$store=(Resolve-Path -LiteralPath $env:FP_STORE_FILE).Path
if($store.StartsWith((Split-Path $PSScriptRoot),[StringComparison]::OrdinalIgnoreCase) -or $store -match 'debug.keystore'){throw 'Use a private release keystore outside the release folder'}
$env:VITE_API_URL=$Origin
$env:VITE_PUBLIC_WEB_URL=$Origin
$env:VITE_GOOGLE_ONLY='true'
npm.cmd run build
Assert-Exit
$assets=Get-ChildItem dist -File -Recurse -Include *.html,*.js,*.json
if($assets | Select-String 'https?://(localhost(?=[:/])|127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)|postgres(ql)?://|BEGIN .*PRIVATE KEY' -Quiet){throw 'Review blocked endpoint or secret in web assets'}
if(!($assets | Select-String -SimpleMatch $Origin -Quiet)){throw 'Expected origin absent'}
& .\node_modules\.bin\cap.cmd sync android
Assert-Exit
Push-Location android
try {
 & .\gradlew.bat --no-daemon assembleRelease bundleRelease
 Assert-Exit
} finally {Pop-Location}
$tools=Get-ChildItem "$env:ANDROID_HOME\build-tools" -Directory | Where-Object Name -Match '^\d+\.\d+\.\d+$' | Sort-Object {[version]$_.Name} -Descending | Select-Object -First 1
$apk='android\app\build\outputs\apk\release\app-release.apk'
$aab='android\app\build\outputs\bundle\release\app-release.aab'
& "$($tools.FullName)\apksigner.bat" verify --verbose --print-certs $apk
Assert-Exit
$badging=& "$($tools.FullName)\aapt.exe" dump badging $apk
Assert-Exit
if(!($badging -match "^package: name='com\.fampocket\.app' versionCode='3'") -or ($badging -match 'application-debuggable')){throw 'Unexpected Android package'}
$verified=& "$env:JAVA_HOME\bin\jarsigner.exe" '-J-Duser.language=en' -verify $aab
Assert-Exit
if(!($verified -match 'jar verified\.')){throw 'Missing bundle signature'}
foreach($ext in 'apk','aab','apk.sha256'){if(Test-Path "../FamPocket-Release.$ext"){throw 'Existing release preserved'}}
Copy-Item $apk ../FamPocket-Release.apk
Copy-Item $aab ../FamPocket-Release.aab
((Get-FileHash $apk -Algorithm SHA256).Hash+'  FamPocket-Release.apk') | Set-Content ../FamPocket-Release.apk.sha256 -Encoding ascii


