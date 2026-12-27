# 1年の振り返りの集計

本番のバックアップから「1年の振り返り」の表示用データを作り、本番のレジストリに登録するまでの手順。
集計はすべてローカルで行い、本番のサーバーには最後の登録だけを流す。

コマンドはすべて `scripts/year-review` で、上から順に実行する。

## 個人情報の扱い

集計用の DB には、全ユーザーの投稿の本文 (ダイレクトと CW 付きを除く) が入る。

- 集計用の DB と、本文を読むコンテナは、外部と通信できない状態 (`--network none`) で動かす。
- 本文や `publish.sql` を、チャットや AI などの外部のサービスに貼らない。相談するときは、人数や件数だけにする。
- 終わったら「後片付け」まで行う。

## 準備

```bash
cd scripts/year-review
docker build -t year-review-words .

# 前に作ったものが残っていれば、中のデータごと消して作り直す
docker rm -f -v misskey-year-review-db
docker run -d --name misskey-year-review-db --network none --shm-size=2g -e POSTGRES_HOST_AUTH_METHOD=trust postgres:18-alpine
sleep 10
docker exec misskey-year-review-db createdb -U postgres work
```

新しいターミナルを開くたびに、次の2行を実行する。

```bash
set -o pipefail
db() { docker exec -i misskey-year-review-db psql -q -U postgres -d work "$@"; }
```

## 1. バックアップから必要な行だけを取り込む

`DUMP` にバックアップの絶対パスを入れる。何度流しても、前の結果は消えて作り直される。

```bash
DUMP=/path/to/postgres_backup.dump

docker run --rm --name year-review-restore --network none -v "$DUMP:/backup.dump:ro" postgres:18-alpine \
  pg_restore --data-only -n public -t user -t note -t note_reaction -t drive_file -t following -t blocking -t muting -t emoji -f - /backup.dump \
  | TMPDIR=/var/tmp python3 extract.py | db -f -; echo "終了コード $?"
```

確認すること:

- `終了コード 0` と表示される。
- `blocking` `drive_file` `emoji` `following` `muting` `note` `note_reaction` `user` の8つの行数が表示される。
  12月26日のバックアップでは、`note` が約8,700万行、`note_reaction` が約1億1,500万行だった。

バックアップを最後まで読むのに30分前後、そのあと DB に入れるのにさらに時間がかかる。行数の表示が全部出たあとも、`終了コード` が出るまで待つ。
途中の一時ファイルと DB で、ディスクを数十GB使う。`/tmp` はメモリ上にあって足りなくなることがあるので、一時ファイルは `/var/tmp` に置く。

期間は既定で 2026-01-01 から 2026-12-30 まで (JST)。`extract.py` の `--since` と `--until` で変えられる。

途中で止めるときは、Ctrl+C のあとに `docker rm -f year-review-restore` も実行する。

## 2. 対象者の基準を決める

対象者は、投稿数が `min_posts` 以上か、リアクション数が `min_reactions` 以上の人。純粋なリノートは投稿数に数えない。
bot も対象に含める。凍結・削除済み・引っ越し済みの人は含めない。

```bash
db -v min_posts=10 -v min_reactions=50 -f - < survey.sql
```

確認すること:

- 「基準ごとの対象人数」で、知らせたい人数に近い基準を探す。
- 「境界付近にいる人」で、「この人には見せたい」と思う人が対象外になっていないかを見る。
- 「対象になる bot」に、見せたい bot が入っている。

この手順で作る表を手順3で使うので、基準が決まっていても必ず一度は実行する。

## 3. 集計する

決めた基準を `min_posts` と `min_reactions` に入れる。

```bash
db -v min_posts=10 -v min_reactions=50 -f - < aggregate.sql

db -f - < words-input.sql | docker run --rm -i --network none -v "$PWD:/app:ro" year-review-words python /app/words.py | db -f -
```

1つ目は、同じ規模の仮のデータで5分半かかった。2つ目は数分の見込み。

基準を変えたときは、この節から後をすべてやり直す。

## 4. 申請した絵文字を加える

ポータルのリポジトリの `packages/backend` で、2026年に申請されて採用された絵文字を取り出す。
D1 全体のエクスポートにはトークンが含まれるので使わない。

```bash
npx wrangler d1 execute portal --remote --json --command "SELECT u.username, e.name, e.created_at FROM emoji_request e JOIN user u ON u.id = e.user_id WHERE e.status = 'approved' AND e.created_at >= 1767193200000 AND e.created_at < 1798642800000" > emoji-requests.json
```

できたファイルを `scripts/year-review` に置いて取り込む。

```bash
python3 requested-emojis.py < emoji-requests.json | db -f -
```

## 5. 結果を確認する

```bash
db -f - < check.sql
```

確認すること:

- 「食い違う人数」が 0 になっている。
- 「数字の範囲」に、ありえない値がない。
- 「多くの人のワードクラウドに出てくる言葉」に、意味のない言葉が並んでいない。並んでいたら `words.py` の `STOP_WORDS` に足して、手順3の2つ目のコマンドからやり直す。
- 「よく接したユーザー」に出てくるアカウントに、bot が混ざっていない。bot は対象者にはなるが、ほかの人の「よく接したユーザー」には出さない。

## 6. 本番に登録する

登録用の SQL を作る。

```bash
db -f - < export.sql > result.tsv && python3 publish.py < result.tsv > publish.sql
```

振り返りの画面を含むバージョンが本番に反映されていることを確かめてから、先に自分のぶんだけを登録して、本番の画面で確認する。

```bash
MY_ID=$(db -Atc "SELECT id FROM yr.\"user\" WHERE is_local AND lower(username) = 'lutica'")
grep "^$MY_ID"$'\t' result.tsv | python3 publish.py > publish-me.sql
```

本番の Misskey のデータベースに `psql` で `publish-me.sql` を流し、`/year-review/2026` を開いて確認する。
問題がなければ、同じように `publish.sql` を流す。

どちらも、ファイルに含まれる人のデータだけを置き換えるので、何度流してもよい。
対象者を減らして登録し直すときは、外れた人のデータが残らないように `python3 publish.py --replace-all` で作る。

## 7. 通知で知らせる

全員ぶんの登録が済んだら、登録した人に1人ずつアプリ通知を送る。日付の制限はないので、年内に送ってもよい。

管理者のアカウントで、設定の「サービス連携」→「アクセストークンの発行」を開く。権限はすべて外し、「管理者権限」の「お知らせを操作する」(`write:admin:announcements`) だけを付けて発行する。
トークンはコマンドに書かず、`アクセストークン:` と聞かれたときに貼り付ける。

`ORIGIN` に本番の URL (`https://` から) を入れる。`USER_AGENT` には、本番への送信に使う User-Agent を入れる。

まず `--send` を付けずに実行して、人数と文面を確認する。何も送られない。

```bash
ORIGIN=
USER_AGENT=
python3 notify.py --origin "$ORIGIN" --user-agent "$USER_AGENT" < result.tsv
```

自分にだけ送って、通知の見た目と、リンクから振り返りが開けることを確認する。

```bash
grep "^$MY_ID"$'\t' result.tsv | python3 notify.py --origin "$ORIGIN" --user-agent "$USER_AGENT" --send
```

問題がなければ全員に送る。自分は送信済みなので飛ばされる。

```bash
python3 notify.py --origin "$ORIGIN" --user-agent "$USER_AGENT" --send < result.tsv
```

5秒に1人ずつ送るので、130人で11分ほどかかる。途中で止まっても、同じコマンドで続きから送れる。送り終えた人は `notified.txt` に残るので、全員に送り終えるまで消さない。
アプリからの通知を受け取らない設定にしている人には届かない。
通知の保存に失敗してもスクリプトには伝わらないので、送っている間はサーバーのエラーログも見ておく。

終わったら、発行したアクセストークンを削除する。

## 本番の集計

試すのは手元にあるバックアップでよいが、最後は 12月31日 0時 (JST) より後に取ったバックアップと、取り直した `emoji-requests.json` を使って、手順1からやり直す。

手順1のあとに、12月30日の投稿が最後まで入っているかを確認する。30日だけ極端に少なければ、バックアップが30日の途中で取られている。

```bash
db -c "SELECT day, count(*) FROM yr.note WHERE day >= '2026-12-24' GROUP BY day ORDER BY day"
```

## 1人ぶんだけで試す

手順1の代わりに次を実行すると、その人が直接関わった行だけを取り込む。

```bash
docker run --rm --name year-review-restore --network none -v "$DUMP:/backup.dump:ro" postgres:18-alpine \
  sh -ec 'pg_restore --data-only -n public -t user -f - /backup.dump; pg_restore --data-only -n public -t note -t note_reaction -t drive_file -t following -t blocking -t muting -t emoji -f - /backup.dump' \
  | TMPDIR=/var/tmp python3 extract.py --only-user lutica | db -f -; echo "終了コード $?"
```

最初にユーザーを特定するためにバックアップを2回読むので、35分ほどかかる。
ほかの人の投稿が入らないので、手順2の人数は意味を持たず、言葉も使った回数だけで選ばれる。
その人によくリアクションした人も、不完全なデータのまま対象者に入る。手順6では `publish-me.sql` だけを使い、`publish.sql` は流さない。手順7の全員への送信も行わない。

## 後片付け

```bash
docker rm -f -v misskey-year-review-db
rm -f emoji-requests.json result.tsv publish.sql publish-me.sql notified.txt
```

ダウンロードしたバックアップも、不要になったら削除する。
