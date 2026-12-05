# SAKITO Rails prototype

This standalone Rails 8 app serves the existing gacha interface and handles point balance and draws in SQLite. The draw controller returns the JSON shape expected by the browser gacha gateway. The Rails app runs without Node; its browser bundle is checked in under `public/gacha/gacha.js`.

## Run

Requires Docker Desktop. From this directory:

```powershell
docker compose up --build
```

Open <http://localhost:4180/>. The prototype shows an unlimited point balance so draws can be repeated without running out. Prize and draw records are saved to SQLite.

## Rebuild the browser bundle

Node is needed only when rebuilding the interface bundle after editing the original React/Three.js source:

```powershell
.\build-gacha.ps1
```

The Rails server and database do not use Node.

## Integration boundary

The browser posts to `POST /user/prizes/draw.json` with Rails' CSRF token. The prototype's points and prize catalog are isolated from the main SAKITO Rails app. Replacing this prototype backend with the main app requires mapping this endpoint to its authenticated `Prize`, `PrizeRate`, and `RolledPrize` transaction and returning the same draw JSON. The main Rails project is not edited by this prototype.
