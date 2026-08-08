-- Prisma schemaとMigration履歴の差分を解消します。
-- 既存の問題・revisionは保持し、JSON由来の識別子と問題形式だけを補完します。

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'QuestionType'
      AND typnamespace = 'public'::regnamespace
  ) THEN
    CREATE TYPE "public"."QuestionType" AS ENUM (
      'term_identification',
      'definition_selection',
      'reason_understanding',
      'condition_judgment',
      'result_prediction'
    );
  END IF;
END
$$;

ALTER TABLE "public"."questions"
ADD COLUMN IF NOT EXISTS "source_id" INTEGER,
ADD COLUMN IF NOT EXISTS "source_category_code" VARCHAR(30);

-- 旧形式ではDB内部IDがJSONの問題IDと一致していたため、移行時のsourceIdへ引き継ぎます。
-- categoryは現在revisionを優先し、未公開問題は最新revisionから補完します。
UPDATE "public"."questions" AS question
SET
  "source_id" = COALESCE(question."source_id", question."id"),
  "source_category_code" = COALESCE(
    question."source_category_code",
    revision."category_code"
  )
FROM "public"."question_revisions" AS revision
WHERE revision."id" = question."current_revision_id"
  AND (
    question."source_id" IS NULL
    OR question."source_category_code" IS NULL
  );

UPDATE "public"."questions" AS question
SET
  "source_id" = COALESCE(question."source_id", question."id"),
  "source_category_code" = COALESCE(
    question."source_category_code",
    revision."category_code"
  )
FROM (
  SELECT DISTINCT ON ("question_id")
    "question_id",
    "category_code"
  FROM "public"."question_revisions"
  ORDER BY "question_id", "revision_number" DESC
) AS revision
WHERE revision."question_id" = question."id"
  AND (
    question."source_id" IS NULL
    OR question."source_category_code" IS NULL
  );

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "public"."questions"
    WHERE "source_id" IS NULL
      OR "source_category_code" IS NULL
  ) THEN
    RAISE EXCEPTION
      'revisionを持たない問題があるため、source identityを安全に補完できません。';
  END IF;
END
$$;

ALTER TABLE "public"."questions"
ALTER COLUMN "source_id" SET NOT NULL,
ALTER COLUMN "source_category_code" SET NOT NULL;

CREATE SEQUENCE IF NOT EXISTS "public"."questions_id_seq";

ALTER SEQUENCE "public"."questions_id_seq"
OWNED BY "public"."questions"."id";

SELECT setval(
  '"public"."questions_id_seq"',
  GREATEST(COALESCE(MAX("id"), 0) + 1, 1),
  false
)
FROM "public"."questions";

ALTER TABLE "public"."questions"
ALTER COLUMN "id" SET DEFAULT nextval('"public"."questions_id_seq"');

CREATE UNIQUE INDEX IF NOT EXISTS
"questions_source_category_code_source_id_key"
ON "public"."questions"("source_category_code", "source_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'questions_source_category_code_fkey'
      AND conrelid = '"public"."questions"'::regclass
  ) THEN
    ALTER TABLE "public"."questions"
    ADD CONSTRAINT "questions_source_category_code_fkey"
    FOREIGN KEY ("source_category_code")
    REFERENCES "public"."question_categories"("code")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;
  END IF;
END
$$;

ALTER TABLE "public"."question_revisions"
ADD COLUMN IF NOT EXISTS "question_type" "public"."QuestionType";

-- 旧revisionには問題形式が保存されていないため、安全に一意に推測できません。
-- 現行JSONのインポートで正しい形式の新revisionへ更新されるまで、汎用形式を設定します。
UPDATE "public"."question_revisions"
SET "question_type" = 'reason_understanding'
WHERE "question_type" IS NULL;

ALTER TABLE "public"."question_revisions"
ALTER COLUMN "question_type" SET NOT NULL;

CREATE INDEX IF NOT EXISTS "question_revisions_question_type_idx"
ON "public"."question_revisions"("question_type");
