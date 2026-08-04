-- 警告: このMigrationは細胞培養クイズへの仕様変更のため、
-- public内のクイズ関連データ（履歴・回答・ブックマーク・問題・revision・分類・カタログ）を破棄して再作成します。
-- public.profiles、profilesの行、Supabase Authのauthスキーマには一切触れません。

-- questionsとquestion_revisionsは相互参照するため、対象を限定した外部キーだけを先に解除します。
ALTER TABLE IF EXISTS "public"."questions"
DROP CONSTRAINT IF EXISTS "questions_current_revision_id_fkey";

DROP TABLE IF EXISTS "public"."quiz_answers";
DROP TABLE IF EXISTS "public"."bookmarks";
DROP TABLE IF EXISTS "public"."quiz_sessions";
DROP TABLE IF EXISTS "public"."question_revisions";
DROP TABLE IF EXISTS "public"."questions";
DROP TABLE IF EXISTS "public"."question_themes";
DROP TABLE IF EXISTS "public"."question_catalog_meta";

DROP TYPE IF EXISTS "public"."QuizThemeFilter";
DROP TYPE IF EXISTS "public"."DifficultyFilter";
DROP TYPE IF EXISTS "public"."Difficulty";
DROP TYPE IF EXISTS "public"."QuizMode";
DROP TYPE IF EXISTS "public"."QuestionStatus";

CREATE TYPE "public"."QuizMode" AS ENUM (
  'normal',
  'review',
  'mistake_review'
);

CREATE TYPE "public"."QuizCategoryFilter" AS ENUM (
  'all',
  'cell_basics',
  'culture_environment',
  'basic_operations',
  'state_evaluation',
  'troubleshooting'
);

CREATE TYPE "public"."QuestionStatus" AS ENUM (
  'draft',
  'published',
  'archived'
);

CREATE TABLE "public"."question_categories" (
  "code" VARCHAR(30) NOT NULL,
  "label" VARCHAR(100) NOT NULL,
  "description" VARCHAR(255) NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_categories_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "public"."questions" (
  "id" INTEGER NOT NULL,
  "status" "public"."QuestionStatus" NOT NULL DEFAULT 'draft',
  "current_revision_id" UUID,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."question_revisions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "question_id" INTEGER NOT NULL,
  "revision_number" INTEGER NOT NULL,
  "category_code" VARCHAR(30) NOT NULL,
  "question_text" TEXT NOT NULL,
  "choices" JSONB NOT NULL,
  "correct_answer_index" SMALLINT NOT NULL,
  "explanation" TEXT NOT NULL,
  "wrong_choice_explanations" JSONB NOT NULL,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_revisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "question_revision_number_positive" CHECK ("revision_number" > 0),
  CONSTRAINT "question_correct_answer_index_range" CHECK ("correct_answer_index" BETWEEN 0 AND 3),
  CONSTRAINT "question_choices_is_array" CHECK (jsonb_typeof("choices") = 'array'),
  CONSTRAINT "question_choices_length" CHECK (jsonb_array_length("choices") = 4)
);

CREATE TABLE "public"."question_catalog_meta" (
  "id" SMALLINT NOT NULL DEFAULT 1,
  "version" BIGINT NOT NULL DEFAULT 1,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_catalog_meta_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "question_catalog_singleton" CHECK ("id" = 1)
);

CREATE TABLE "public"."quiz_sessions" (
  "id" VARCHAR(100) NOT NULL,
  "user_id" UUID NOT NULL,
  "mode" "public"."QuizMode" NOT NULL,
  "category_filter" "public"."QuizCategoryFilter" NOT NULL,
  "question_count" SMALLINT NOT NULL,
  "correct_count" SMALLINT NOT NULL,
  "started_at" TIMESTAMPTZ(6) NOT NULL,
  "completed_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "quiz_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "quiz_session_counts_valid" CHECK (
    "question_count" > 0
    AND "correct_count" >= 0
    AND "correct_count" <= "question_count"
  )
);

CREATE TABLE "public"."quiz_answers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "session_id" VARCHAR(100) NOT NULL,
  "question_id" INTEGER NOT NULL,
  "question_revision_id" UUID,
  "order" SMALLINT NOT NULL,
  "selected_answer_index" SMALLINT NOT NULL,
  "correct_answer_index" SMALLINT NOT NULL,
  "is_correct" BOOLEAN NOT NULL,
  "answered_at" TIMESTAMPTZ(6) NOT NULL,
  "question_snapshot" JSONB NOT NULL,
  CONSTRAINT "quiz_answers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "quiz_answer_order_positive" CHECK ("order" > 0),
  CONSTRAINT "quiz_selected_answer_index_range" CHECK ("selected_answer_index" BETWEEN 0 AND 3),
  CONSTRAINT "quiz_correct_answer_index_range" CHECK ("correct_answer_index" BETWEEN 0 AND 3)
);

CREATE TABLE "public"."bookmarks" (
  "user_id" UUID NOT NULL,
  "question_id" INTEGER NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "bookmarks_pkey" PRIMARY KEY ("user_id", "question_id")
);

CREATE UNIQUE INDEX "questions_current_revision_id_key"
ON "public"."questions"("current_revision_id");

CREATE INDEX "questions_status_idx"
ON "public"."questions"("status");

CREATE UNIQUE INDEX "question_revisions_question_id_revision_number_key"
ON "public"."question_revisions"("question_id", "revision_number");

CREATE INDEX "question_revisions_category_code_idx"
ON "public"."question_revisions"("category_code");

CREATE INDEX "quiz_sessions_user_id_completed_at_idx"
ON "public"."quiz_sessions"("user_id", "completed_at" DESC);

CREATE UNIQUE INDEX "quiz_answers_session_id_question_id_key"
ON "public"."quiz_answers"("session_id", "question_id");

CREATE INDEX "quiz_answers_session_id_order_idx"
ON "public"."quiz_answers"("session_id", "order");

CREATE INDEX "quiz_answers_question_id_answered_at_idx"
ON "public"."quiz_answers"("question_id", "answered_at" DESC);

CREATE INDEX "bookmarks_user_id_created_at_idx"
ON "public"."bookmarks"("user_id", "created_at" DESC);

ALTER TABLE "public"."quiz_sessions"
ADD CONSTRAINT "quiz_sessions_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "public"."question_revisions"
ADD CONSTRAINT "question_revisions_question_id_fkey"
FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "public"."question_revisions"
ADD CONSTRAINT "question_revisions_category_code_fkey"
FOREIGN KEY ("category_code") REFERENCES "public"."question_categories"("code")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "public"."questions"
ADD CONSTRAINT "questions_current_revision_id_fkey"
FOREIGN KEY ("current_revision_id") REFERENCES "public"."question_revisions"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "public"."quiz_answers"
ADD CONSTRAINT "quiz_answers_session_id_fkey"
FOREIGN KEY ("session_id") REFERENCES "public"."quiz_sessions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "public"."quiz_answers"
ADD CONSTRAINT "quiz_answers_question_revision_id_fkey"
FOREIGN KEY ("question_revision_id") REFERENCES "public"."question_revisions"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "public"."bookmarks"
ADD CONSTRAINT "bookmarks_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "public"."bookmarks"
ADD CONSTRAINT "bookmarks_question_id_fkey"
FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "public"."question_categories"
  ("code", "label", "description", "sort_order")
VALUES
  ('cell_basics', '細胞の基礎', '細胞の種類、増殖、細胞死などの基礎を学びます。', 1),
  ('culture_environment', '培養環境', '培地、温度、pH、CO₂などの培養条件を学びます。', 2),
  ('basic_operations', '基本操作', '播種、継代、培地交換、凍結保存などを学びます。', 3),
  ('state_evaluation', '状態評価', '細胞密度、形態、生存率、増殖状態などを学びます。', 4),
  ('troubleshooting', 'トラブル対応', '増殖不良、接着不良、コンタミなどの原因と対応を学びます。', 5);

INSERT INTO "public"."question_catalog_meta" ("id", "version")
VALUES (1, 1);

CREATE OR REPLACE FUNCTION "public"."set_learning_updated_at"()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER "question_categories_set_updated_at"
BEFORE UPDATE ON "public"."question_categories"
FOR EACH ROW
EXECUTE FUNCTION "public"."set_learning_updated_at"();

CREATE TRIGGER "questions_set_updated_at"
BEFORE UPDATE ON "public"."questions"
FOR EACH ROW
EXECUTE FUNCTION "public"."set_learning_updated_at"();

CREATE TRIGGER "question_catalog_meta_set_updated_at"
BEFORE UPDATE ON "public"."question_catalog_meta"
FOR EACH ROW
EXECUTE FUNCTION "public"."set_learning_updated_at"();

ALTER TABLE "public"."quiz_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."quiz_answers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."bookmarks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."question_categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."questions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."question_revisions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."question_catalog_meta" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."quiz_sessions" FROM anon, authenticated;
REVOKE ALL ON TABLE "public"."quiz_answers" FROM anon, authenticated;
REVOKE ALL ON TABLE "public"."bookmarks" FROM anon, authenticated;
REVOKE ALL ON TABLE "public"."question_categories" FROM anon, authenticated;
REVOKE ALL ON TABLE "public"."questions" FROM anon, authenticated;
REVOKE ALL ON TABLE "public"."question_revisions" FROM anon, authenticated;
REVOKE ALL ON TABLE "public"."question_catalog_meta" FROM anon, authenticated;
