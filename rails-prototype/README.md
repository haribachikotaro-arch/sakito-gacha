# SAKITO ガチャ Rails プロトタイプ

このフォルダーだけで起動できる、ガチャ画面のRailsプロトタイプです。Rails 8、Ruby 3.3、SQLiteを使います。ガチャ画面の配信と抽選APIはRailsが担当し、ブラウザー側の演出は同梱済みのファイルを使います。

## 起動に必要なもの

- Docker Desktop（WindowsまたはMac）、またはDocker EngineとDocker Compose v2（Linux）
- Dockerが起動していること
- ホストPCの4180番ポートが空いていること

Ruby、Rails、Node.jsをホストPCへ個別にインストールしなくても起動できます。WindowsではDocker DesktopのWSL 2バックエンドを有効にしてください。

## 起動方法

1. このリポジトリをPCへクローンするか、`rails-prototype` フォルダーを受け取ります。
2. Docker Desktop（LinuxではDocker Engine）を起動します。
3. ターミナルでこのフォルダーへ移動します。
4. 次のコマンドを実行します。

```sh
docker compose up --build
```

初回はRubyイメージやGemの取得、アプリのビルドに時間がかかります。ログにRailsの起動完了が表示されたら、ブラウザーで次を開いてください。

<http://localhost:4180/>

初回は120 ptから始まります。単発は10 pt、10連は100 ptで、残高が100 pt以上のときに10連を選べます。残高と抽選履歴はSQLiteへ保存されます。演出確認で残高を無制限にする場合は、Composeの環境変数 `SAKITO_UNLIMITED_POINTS` に `true` を指定して起動してください。

docker compose up


## 停止とデータ

起動中のターミナルで `Ctrl+C` を押して停止します。別のターミナルから停止する場合は、このフォルダーで実行してください。

```sh
docker compose down
```

抽選履歴などのSQLiteデータはDockerの `gacha_data` ボリュームに保存され、通常の停止では残ります。データを含めて初期化する場合だけ、次を実行します。**この操作で保存データも削除されます。**

```sh
docker compose down --volumes
```

## 4180番ポートが使用中の場合

`compose.yaml` の `ports` を、例えば次のように変更します。

```yaml
ports:
  - "4181:3000"
```

再起動後は <http://localhost:4181/> を開きます。左側の番号がPC側のポート、右側の `3000` がコンテナ内のポートです。

## ガチャ画面を編集する場合

### 1回ガチャ専用で起動する

WSLでこのフォルダーから次を実行します。10連ボタンを表示せず、10連の抽選リクエストも拒否します。

```sh
SAKITO_SINGLE_DRAW_ONLY=true docker compose up --build
```

通常版へ戻すときは `SAKITO_SINGLE_DRAW_ONLY=false docker compose up` を実行します。

### 画面の配信ファイルを更新する

Railsを起動するだけならNode.jsは不要です。React／Three.jsの画面ソースを変更して配信ファイルを作り直す場合は、親プロジェクトのフロントエンドソースとNode.jsが必要です。

WindowsのPowerShellで、このフォルダーから次を実行すると、画面のJavaScriptとCSSを `public/gacha/` へ反映します。

```powershell
.\build-gacha.ps1
```

この処理はNode.jsの `npx esbuild` を使います。画面ソースを変更していない場合は実行不要です。別のPCでこのフォルダーだけを受け取った場合、同梱済みの `public/gacha/` をそのまま配信できます。ソースから再ビルドするには、親プロジェクトを含むリポジトリとNode.jsも用意してください。

Dockerでは `public/gacha/` の更新はブラウザーの再読み込みで反映されます。Railsのコードや設定を変えた場合は `docker compose up --build` でイメージを作り直してください。WindowsとWSLの間でRailsが毎回ソースを走査する負荷を避けるため、Railsのコードはイメージ内から読み込みます。

## よくある確認

Dockerの状態を確認します。

```sh
docker compose ps
```

ログを確認します。

```sh
docker compose logs -f web
```

起動できない場合は、Dockerが起動していることと、4180番ポートが他のアプリに使われていないことを確認してください。

## SAKITO本体との関係

これは本体サイトとは独立した試作用アプリです。ポイント残高と抽選APIはプロトタイプ専用で、本番の認証、ポイント、景品データとは接続していません。本体Railsアプリへ統合する場合は、認証済みユーザーの抽選処理へAPIを接続する必要があります。

### SAKITO に反映する場合

PowerShell でリポジトリのルートから実行します。

```powershell
.\rails-prototype\build-gacha.ps1 -ForSakito
```

生成先は `rails-prototype/sakito-build/public/gacha/` です。
初回移行や構成を再生成する際は、`gacha.js`、CSS 4 ファイル、`components/`、`lib/`、`vendor/` を SAKITO の `public/gacha/` にコピーします。以降の演出編集は SAKITO 側の JavaScript と CSS で行えます。再生成した出力を上書きすると直接編集した内容も置き換わります。
SAKITO 向けの配色や配置を変更する場合は `rails-prototype/sakito-integration.css` を編集します。
`-ForSakito` を省略したビルドは単体プロトタイプ向けです。

