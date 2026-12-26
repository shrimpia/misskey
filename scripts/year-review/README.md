# 1年の振り返りの集計

本番のバックアップから「1年の振り返り」の表示用データを作り、本番のレジストリに登録するまでの手順。
集計はすべてローカルで行い、本番のサーバーには最後の登録だけを流す。

## 準備

```bash
cd scripts/year-review

# 外部と通信できない、集計専用の PostgreSQL
docker run -d --name misskey-year-review-db --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:18-alpine
docker exec misskey-year-review-db createdb -U postgres work

# 単語の抽出に使う Sudachi
docker build -t year-review-words .

db() { docker exec -i misskey-year-review-db psql -q -U postgres -d work "$@"; }
```

## 1. バックアップから必要な行だけを取り込む

`pg_dump` のテキスト形式を渡す。圧縮されていれば `zcat` などで展開しながら流す。

```bash
python3 extract.py < backup.sql | db
```

期間は既定で 2026-01-01 から 2026-12-30 まで (JST)。`--since` と `--until` で変えられる。

## 2. 対象者の基準を決める

```bash
db < survey.sql
```

## 3. 集計する

```bash
# min_days は活動日数、min_posts は投稿数の下限
db -v min_days=30 -v min_posts=10 -f - < aggregate.sql

db -f - < words-input.sql | docker run --rm -i --network none -v "$PWD:/app:ro" year-review-words python /app/words.py | db
```

対象者の基準を変えたときは、この節から後をすべてやり直す。

## 4. 申請した絵文字を加える

ポータルのリポジトリの `packages/backend` で、2026年に申請されて採用された絵文字を取り出す。

```bash
npx wrangler d1 execute portal --remote --json --command "SELECT u.username, e.name, e.created_at FROM emoji_request e JOIN user u ON u.id = e.user_id WHERE e.status = 'approved' AND e.created_at >= 1767193200000 AND e.created_at < 1798642800000" > emoji-requests.json
```

`scripts/year-review` に戻って取り込む。

```bash
python3 requested-emojis.py < emoji-requests.json | db
```

## 5. 本番に登録する

```bash
db -f - < export.sql | python3 publish.py > publish.sql
```

できた `publish.sql` を、本番の Misskey のデータベースに `psql` で流す。すでに登録があれば置き換える。

## 後片付け

```bash
docker rm -f -v misskey-year-review-db
rm emoji-requests.json publish.sql
```
