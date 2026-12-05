# Railsガチャ接続

このリポジトリはNext.js上で単独実行できるガチャ試作です。抽選の接続処理は `src/lib/gacha/gateway.ts` にまとめてあり、`window.SAKITO_DRAW_ENDPOINT` が未設定ならローカル抽選、設定されていれば指定URLへ接続します。

## 抽選APIの契約

Railsから読み込む画面に、抽選APIのURLを設定します。

```html
<meta name="csrf-token" content="...">
<script>window.SAKITO_DRAW_ENDPOINT = "/user/prizes/draw.json";</script>
```

ガチャ演出完了時に、同一オリジンのCookieとCSRFトークンを付けて次のJSONをPOSTします。

```json
{ "cost": 10 }
```

成功時は次の形式のJSONを返してください。

```json
{
  "type": "gold",
  "color": "gold",
  "title": "KITランチ",
  "store": "ラテラ",
  "expiry": "2027/01/04"
}
```

`type` は `gold`、`normal`、`none`、`miss` のいずれか、`color` は `gold`、`black`、`gray`、`blue`、`orange`、`green`、`red`、`purple` のいずれかです。エラー時はHTTPエラーで通知します。

## Railsへ組み込むときの境界

Rails側で認証、ポイント残高、抽選、引換券の保存を確定してください。ブラウザーから送る `cost` や抽選結果を信用せず、既存の `Prize` / `PrizeRate` / `RolledPrize` のルールをサーバー側で適用する必要があります。

Railsの現在の `POST /user/prizes` はHTML画面を返すため、このJSON契約とはまだ一致しません。また本試作ではポイント表示と引換券コレクションをブラウザー内で管理しています。Rails側のガチャ画面と機能を完全に置き換えるには、JSON応答、ポイント残高の初期取得・更新、保存済み引換券の取得をRails側へ追加し、認証済みの同一オリジンでこの画面を読み込む接続作業が必要です。Railsリポジトリは変更していません。
