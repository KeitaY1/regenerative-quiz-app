CREATE TYPE "QuizMode" AS ENUM (
  'normal',
  'review',
  'mistake_review'
);

CREATE TYPE "QuizThemeFilter" AS ENUM (
  'all',
  'basic',
  'stem_cell',
  'ips',
  'immune',
  'cell_culture'
);

CREATE TYPE "DifficultyFilter" AS ENUM (
  'all',
  'beginner',
  'intermediate_or_advanced'
);

CREATE TYPE "Difficulty" AS ENUM (
  'beginner',
  'intermediate',
  'advanced'
);

CREATE TYPE "QuestionStatus" AS ENUM (
  'draft',
  'published',
  'archived'
);

CREATE TABLE "question_themes" (
  "code" VARCHAR(30) NOT NULL,
  "label" VARCHAR(100) NOT NULL,
  "description" VARCHAR(255) NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_themes_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "questions" (
  "id" INTEGER NOT NULL,
  "status" "QuestionStatus" NOT NULL DEFAULT 'draft',
  "current_revision_id" UUID,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "question_revisions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "question_id" INTEGER NOT NULL,
  "revision_number" INTEGER NOT NULL,
  "theme_code" VARCHAR(30) NOT NULL,
  "difficulty" "Difficulty" NOT NULL,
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

CREATE TABLE "question_catalog_meta" (
  "id" SMALLINT NOT NULL DEFAULT 1,
  "version" BIGINT NOT NULL DEFAULT 1,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_catalog_meta_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "question_catalog_singleton" CHECK ("id" = 1)
);

CREATE TABLE "quiz_sessions" (
  "id" VARCHAR(100) NOT NULL,
  "user_id" UUID NOT NULL,
  "mode" "QuizMode" NOT NULL,
  "theme_filter" "QuizThemeFilter" NOT NULL,
  "difficulty_filter" "DifficultyFilter" NOT NULL,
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

CREATE TABLE "quiz_answers" (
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

CREATE TABLE "bookmarks" (
  "user_id" UUID NOT NULL,
  "question_id" INTEGER NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "bookmarks_pkey" PRIMARY KEY ("user_id", "question_id")
);

CREATE UNIQUE INDEX "questions_current_revision_id_key"
ON "questions"("current_revision_id");

CREATE INDEX "questions_status_idx"
ON "questions"("status");

CREATE UNIQUE INDEX "question_revisions_question_id_revision_number_key"
ON "question_revisions"("question_id", "revision_number");

CREATE INDEX "question_revisions_theme_code_difficulty_idx"
ON "question_revisions"("theme_code", "difficulty");

CREATE INDEX "quiz_sessions_user_id_completed_at_idx"
ON "quiz_sessions"("user_id", "completed_at" DESC);

CREATE UNIQUE INDEX "quiz_answers_session_id_question_id_key"
ON "quiz_answers"("session_id", "question_id");

CREATE INDEX "quiz_answers_session_id_order_idx"
ON "quiz_answers"("session_id", "order");

CREATE INDEX "quiz_answers_question_id_answered_at_idx"
ON "quiz_answers"("question_id", "answered_at" DESC);

CREATE INDEX "bookmarks_user_id_created_at_idx"
ON "bookmarks"("user_id", "created_at" DESC);

ALTER TABLE "quiz_sessions"
ADD CONSTRAINT "quiz_sessions_user_id_fkey"
FOREIGN KEY ("user_id")
REFERENCES "profiles"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

ALTER TABLE "question_revisions"
ADD CONSTRAINT "question_revisions_question_id_fkey"
FOREIGN KEY ("question_id")
REFERENCES "questions"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

ALTER TABLE "question_revisions"
ADD CONSTRAINT "question_revisions_theme_code_fkey"
FOREIGN KEY ("theme_code")
REFERENCES "question_themes"("code")
ON DELETE RESTRICT
ON UPDATE CASCADE;

ALTER TABLE "questions"
ADD CONSTRAINT "questions_current_revision_id_fkey"
FOREIGN KEY ("current_revision_id")
REFERENCES "question_revisions"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;

ALTER TABLE "quiz_answers"
ADD CONSTRAINT "quiz_answers_session_id_fkey"
FOREIGN KEY ("session_id")
REFERENCES "quiz_sessions"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

ALTER TABLE "quiz_answers"
ADD CONSTRAINT "quiz_answers_question_revision_id_fkey"
FOREIGN KEY ("question_revision_id")
REFERENCES "question_revisions"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;

ALTER TABLE "bookmarks"
ADD CONSTRAINT "bookmarks_user_id_fkey"
FOREIGN KEY ("user_id")
REFERENCES "profiles"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

ALTER TABLE "bookmarks"
ADD CONSTRAINT "bookmarks_question_id_fkey"
FOREIGN KEY ("question_id")
REFERENCES "questions"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

INSERT INTO "question_catalog_meta" ("id", "version")
VALUES (1, 1)
ON CONFLICT ("id") DO NOTHING;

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

CREATE TRIGGER "question_themes_set_updated_at"
BEFORE UPDATE ON "question_themes"
FOR EACH ROW
EXECUTE FUNCTION "public"."set_learning_updated_at"();

CREATE TRIGGER "questions_set_updated_at"
BEFORE UPDATE ON "questions"
FOR EACH ROW
EXECUTE FUNCTION "public"."set_learning_updated_at"();

CREATE TRIGGER "question_catalog_meta_set_updated_at"
BEFORE UPDATE ON "question_catalog_meta"
FOR EACH ROW
EXECUTE FUNCTION "public"."set_learning_updated_at"();

ALTER TABLE "quiz_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "quiz_answers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bookmarks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "question_themes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "questions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "question_revisions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "question_catalog_meta" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "quiz_sessions" FROM anon, authenticated;
REVOKE ALL ON TABLE "quiz_answers" FROM anon, authenticated;
REVOKE ALL ON TABLE "bookmarks" FROM anon, authenticated;
REVOKE ALL ON TABLE "question_themes" FROM anon, authenticated;
REVOKE ALL ON TABLE "questions" FROM anon, authenticated;
REVOKE ALL ON TABLE "question_revisions" FROM anon, authenticated;
REVOKE ALL ON TABLE "question_catalog_meta" FROM anon, authenticated;
