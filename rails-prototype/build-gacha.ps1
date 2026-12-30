param([switch]$ForSakito)

$ErrorActionPreference = "Stop"
$work = "sakito-build/work"
$destination = if ($ForSakito) { "sakito-build/public/gacha" } else { "public/gacha" }

Push-Location $PSScriptRoot
try {
    if ($ForSakito -and (Test-Path -LiteralPath $destination)) {
        $expected = Join-Path $PSScriptRoot "sakito-build\public\gacha"
        $resolved = (Resolve-Path -LiteralPath $destination).ProviderPath
        $item = Get-Item -LiteralPath $resolved -Force
        if ($resolved -ne $expected -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Unexpected generated output directory: $resolved"
        }
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
    New-Item -ItemType Directory -Force -Path $destination | Out-Null
    Copy-Item -LiteralPath ../public/gacha/cabinet.webp -Destination $destination
    if ($ForSakito) {
        $sources = Get-ChildItem ../src/components, ../src/lib/gacha -Recurse -File -Include *.ts,*.tsx | ForEach-Object FullName
        npx.cmd --yes esbuild@0.25.12 gacha-entry.tsx @sources --format=esm --target=es2020 --jsx=automatic --outbase=.. "--outdir=$work/compiled"
        if ($LASTEXITCODE -ne 0) { throw "SAKITO source conversion failed" }
        node ../scripts/build-sakito-modules.cjs $destination $work
        if ($LASTEXITCODE -ne 0) { throw "SAKITO module build failed" }
        $entries = Get-ChildItem -LiteralPath "$work/vendor-input" -Filter '*.js' | ForEach-Object FullName
        npx.cmd --yes esbuild@0.25.12 @entries --bundle --splitting --minify --format=esm --target=es2020 "--outdir=$destination/vendor"
        if ($LASTEXITCODE -ne 0) { throw "SAKITO library build failed" }
        node ../scripts/build-sakito-styles.cjs $destination
        if ($LASTEXITCODE -ne 0) { throw "SAKITO stylesheet build failed" }
        Copy-Item -LiteralPath sakito-integration.css -Destination "$destination/integration.css"
    } else {
        npx.cmd --yes esbuild@0.25.12 gacha-entry.tsx --bundle --minify --format=iife --target=es2020 --tsconfig=../tsconfig.json "--outfile=$destination/gacha.js"
        if ($LASTEXITCODE -ne 0) { throw "Gacha JavaScript build failed" }
        Copy-Item -LiteralPath ../src/app/styles/base.css, ../src/app/styles/coin.css, ../src/app/styles/results.css -Destination $destination
    }
} finally {
    Pop-Location
}
