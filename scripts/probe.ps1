# Copy only into an ignored, isolated CLI emulator directory. Never deploy this target.
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot
Set-Location $repo
$rc = Get-Content -Raw .catalystrc | ConvertFrom-Json
if ($rc.projects.Count -ne 1 -or $rc.projects[0].id -ne '61518000000112001' -or $rc.projects[0].env[0].name -ne 'Development') { throw 'Wrong project' }
$target = '.local/probe/functions/integrity_probe'
New-Item -ItemType Directory -Force $target | Out-Null
Copy-Item .catalystrc .local/probe
'{"functions":{"targets":["integrity_probe"],"source":"functions"}}' | Set-Content .local/probe/catalyst.json
Copy-Item scripts/probe.cjs "$target/index.js"
(Get-Content functions/campusync_api/catalyst-config.json -Raw).Replace('campusync_api','integrity_probe') | Set-Content "$target/catalyst-config.json"
'{"name":"integrity_probe","version":"1.0.0","main":"index.js","dependencies":{"zcatalyst-sdk-node":"3.4.0"}}' | Set-Content "$target/package.json"
Set-Location $target
npm.cmd install --ignore-scripts --no-fund --no-audit
if ($LASTEXITCODE) {throw 'Probe install failed'}
Set-Location ../..
catalyst.cmd serve --only functions --no-open --no-watch --http 3043 --dc in
