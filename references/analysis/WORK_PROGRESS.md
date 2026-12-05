# Rails ガチャ試作の進捗

## 今回の作業

- `rails-prototype/` に独立した Rails 8 アプリを追加。Ruby 3.3 と SQLite を使い、Node のサーバーなしで起動できる。
- 既存の React Three Fiber 製ガチャ画面をビルド済みの `rails-prototype/public/gacha/gacha.js` として配信し、Rails の画面・抽選 API・SQL データベースへ接続。
- セッションごとのポイント、抽選結果、景品マスタを SQLite に保存。抽選時はサーバー側でポイント確認・減算・結果記録をトランザクション内で実行。
- `src/lib/gacha/controller.ts` の状態表示値が数値テーブルへ誤って入っていた箇所と、壊れた画面文言を修正。Rails 用バンドルを再生成。
- 元の `sakito` Rails リポジトリは変更していない。

## 検証

- Rails コンテナを Docker Compose で起動。`http://127.0.0.1:4180/up` が HTTP 200。
- `rails zeitwerk:check` 成功。ルートにガチャ画面、`POST /user/prizes/draw.json`、`/up` が登録されている。
- Playwright で画面を開き、3D コインを操作して抽選し、結果ダイアログ表示まで確認。ブラウザーエラーは `[]`。
- SQLite にプレイヤー 4 件、景品 12 件、抽選記録 3 件を確認。Playwright の最終実行では `+1 pt` の結果と残高 111 pt を画面で確認。
- `npm.cmd run typecheck` 成功。`git diff --check` 成功。
- `docker compose build` 成功。再生成したコンテナで `/up` と `/` の HTTP 200、および Playwright の再実行に成功。
- スクリーンショットは `rails-prototype/artifacts/` に保存。

## 変更ファイル

- `rails-prototype/` 以下: Rails アプリ、SQLite スキーマ、景品 seed、Docker 起動設定、既存ガチャ画面のバンドルと CSS、README。
- `src/lib/gacha/controller.ts`: 状態番号と表示文言の型エラーを修正。
- `references/analysis/WORK_PROGRESS.md`: この記録。

## 未完了・制約

- このプロトタイプは単独起動用で、既存の `sakito` に未接続。置き換え時は、同アプリの認証済みユーザー、ポイント、`Prize` / `PrizeRate` / `RolledPrize` に合わせて JSON API を実装する必要がある。指定により同リポジトリは編集していない。
- SQLite は単体試作向け。既存 Rails の MySQL データをそのまま共有する構成ではない。
- ガチャ演出は既存のフロントエンド実装を引き継いだ。Playwright の飛行中画像ではコインが筐体上部の収納部付近を通過しており、投入口へ差し込まれる見え方は未解決。今回の Rails 移植作業では演出自体を変更していない。
- Playwright の確認用動画は未生成。スクリーンショットのみ。

## 起動時のPID問題

- WSLから再起動すると、前回の停止時に共有ディレクトリの `tmp/pids/server.pid` が残り、Railsが `A server is already running` で終了するケースを確認。
- Docker起動コマンドを変更し、PIDファイルをコンテナの `/tmp/rails-prototype.pid` に置くようにした。`docker compose up --build -d` 後、`/up` と `/` がどちらも HTTP 200 になることを確認。

## 次に行う作業

1. `cd rails-prototype` で `docker compose up --build` を実行し、`http://localhost:4180/` を開く。
2. 必要なら移植先 Rails アプリ側に認証済み JSON 抽選 API を追加し、画面の CSRF・ポイント初期値・保存チケット取得も接続する。
3. コインの投入口到達とカプセル排出モーションは別途、ブラウザー映像を見ながら修正・再検証する。
