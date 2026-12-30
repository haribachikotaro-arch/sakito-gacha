# SAKITO ガチャ Rails 1回専用版

Docker Desktopを起動し、WSLのターミナルでこのフォルダーに移動します。

    cd "/mnt/c/Users/harib/Desktop/ikinuki/ガチャ/rails-prototype-single"
    docker compose up --build

Railsの起動後に <http://localhost:4182/> を開きます。2回目以降は同じフォルダーで docker compose up を実行します。停止は Ctrl+C です。

初回は120 ptから始まります。1回は10 ptです。10連ボタンは表示されず、APIでも10連は受け付けません。
ポイントと抽選履歴はこの版専用のDockerボリュームに保存されます。

画面の配信ファイルは public/gacha/ に同梱されています。起動にNode.jsは不要です。親プロジェクトで演出を変更した場合は、そのソースとNode.jsがある状態で、このフォルダーからPowerShellで .\build-gacha.ps1 を実行します。Railsのコードを変更した場合は docker compose up --build で反映します。
