$ErrorActionPreference = "Stop"

npx --yes esbuild@0.25.12 gacha-entry.tsx --bundle --minify --format=iife --target=es2020 --tsconfig=../tsconfig.json --outfile=public/gacha/gacha.js
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Copy-Item -LiteralPath ../src/app/styles/base.css, ../src/app/styles/coin.css, ../src/app/styles/results.css -Destination public/gacha
