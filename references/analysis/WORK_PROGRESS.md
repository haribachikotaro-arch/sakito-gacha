# 作業進捗

## 今回確認した状態

- ブランチは `2026_1120`。既存の未コミット変更と未追跡の `references/`、`scripts/`、`CoinFlightScene.tsx` を保持した。
- 参考動画の分析記録を確認した。動画から投入口までの連続した投げ入れ軌道は観測できず、現在の投入口への飛行と遮蔽は推定区間として実装されている。
- React Three Fiber のコインシーンと Matter.js のカプセル物理ロールは既に導入済みだった。

## 今回の変更

- `src/components/CoinFlightScene.tsx`
  - 初期コインを不透明な銀灰色の材質に変更した。
  - 充電中は同一Meshの `MeshPhysicalMaterial.color` を灰色から金色へ滑らかに補間するようにした。
  - S刻印、円筒形状、厚み、位置、回転を維持したまま飛行へ引き継ぐ。
  - 飛行開始時に金色材質を維持し、再実行時にタイマーと完了フラグを初期化する。
- `src/lib/gacha/controller.ts`
  - 3DコインのPointer Capture喪失時にキャンセル復帰する `lostpointercapture` を追加した。
- `scripts/verify-gacha.mjs`
  - ページ再読み込み、灰色充電中のスクリーンショット、実コインのdown/move/upを含む通し検証へ更新した。

## 検証

- `npx.cmd tsc --noEmit` は成功した。
- `npx.cmd next build` は成功した。
- `git diff --check` は `src/app/layout.tsx` に既存の末尾空白とEOF空行を報告した。今回の変更によるものではないため保持している。
- `scripts/verify-gacha.mjs` は実際の `page.mouse.down`、下方向ドラッグ、`page.mouse.up`、飛行中と排出後のスクリーンショットを含むことを確認した。
- ローカル開発サーバーは `127.0.0.1:4173` への権限エラーでこのセッションから新規起動できなかった。既存Chromeの確認はウィンドウ最小化状態で自動操作が継続できず、Playwrightの実ブラウザ一連テストは未完了。

## 未完了

- Headed/Headless Playwrightで灰色、色変化、ドラッグ、飛行、挿入、ハンドル回転、カプセル落下・転がり、結果表示を通しで撮影する。
- 参考動画の観測区間と実装画面を比較し、推定区間の軌道と挿入タイミングを必要に応じて微調整する。
- `git diff --check` の既存末尾空白を整理するか、既存変更として扱うかを判断する。

## 2026-12-02 �����C��

- �ŐV�摜���m�F���A�����R�C�����K�`���@��`�Ɠ�������`����z�u����悤�C���B
- R3F�R�C����S�ASAKITO�A���S�~�A�O��64���݁A���݂̂������������ǉ��B
- ��D�F�𖾂邢��F�֒������A�S�����𓯂��ގ���ԂɎQ���������B
- �^�`�F�b�N�����B���u���E�U�ʂ����؂͂��̎��_�Ŗ����{�B

## 2026-12-04 — ロゴの高さへの投げ上げと上端からの投入
- CoinFlightScene.tsx、controller.ts、globals.css を変更。ロゴ中央を軌道の頂点に、スリット中央を遮蔽境界に使用。飛行開始時刻を最初の飛行フレームで設定。ガイドはコインの後ろに配置。
- Playwright / Chromium、1280×900 のマウスドラッグで確認。comparison/logo-apex.png、slot-halfway.png、slot-complete.png に記録。833ms・1680ms は throwing、1870ms は turning。型チェックと git diff --check 成功。実機タッチは未検証。
