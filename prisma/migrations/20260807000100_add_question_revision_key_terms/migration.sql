-- 重要用語も回答時点の教材内容として再現できるよう、問題revisionへ保存する。
-- 既存revisionは教材データ更新まで空配列とし、JSON更新後の再インポートで有効な新revisionへ進める。
ALTER TABLE "public"."question_revisions"
ADD COLUMN "key_terms" JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "public"."question_revisions"
ALTER COLUMN "key_terms" DROP DEFAULT;

ALTER TABLE "public"."question_revisions"
ADD CONSTRAINT "question_revisions_key_terms_is_array"
CHECK (jsonb_typeof("key_terms") = 'array');
