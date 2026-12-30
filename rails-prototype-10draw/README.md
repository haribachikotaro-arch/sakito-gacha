# SAKITO ガチャ Rails 10連対応版

Docker Desktopを起動し、WSLのターミナルでこのフォルダーに移動します。

    cd "/mnt/c/Users/harib/Desktop/ikinuki/ガチャ/rails-prototype-10draw"
    docker compose up --build

Railsの起動後に <http://localhost:4181/> を開きます。2回目以降は同じフォルダーで docker compose up を実行します。停止は Ctrl+C です。

初回は120 ptから始まります。1回は10 pt、10連は100 ptです。100 pt以上で10連を選べます。
ポイントと抽選履歴はこの版専用のDockerボリュームに保存されます。

画面の配信ファイルは public/gacha/ に同梱されています。起動にNode.jsは不要です。親プロジェクトで演出を変更した場合は、そのソースとNode.jsがある状態で、このフォルダーからPowerShellで .\build-gacha.ps1 を実行します。Railsのコードを変更した場合は docker compose up --build で反映します。
