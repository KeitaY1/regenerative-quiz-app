-- CreateEnum
CREATE TYPE "ConfirmationTestAttemptStatus" AS ENUM ('in_progress', 'submitted', 'expired');

-- CreateTable
CREATE TABLE "confirmation_test_weeks" (
    "id" UUID NOT NULL,
    "week_key" VARCHAR(10) NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "question_count" SMALLINT NOT NULL,
    "sampling_version" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "confirmation_test_weeks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "confirmation_test_questions" (
    "id" UUID NOT NULL,
    "confirmation_test_week_id" UUID NOT NULL,
    "question_revision_id" UUID NOT NULL,
    "order" SMALLINT NOT NULL,
    "question_snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "confirmation_test_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "confirmation_test_attempts" (
    "id" UUID NOT NULL,
    "confirmation_test_week_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "ConfirmationTestAttemptStatus" NOT NULL DEFAULT 'in_progress',
    "choice_order_version" SMALLINT NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitted_at" TIMESTAMPTZ(6),
    "expired_at" TIMESTAMPTZ(6),
    "correct_count" SMALLINT,

    CONSTRAINT "confirmation_test_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "confirmation_test_answers" (
    "attempt_id" UUID NOT NULL,
    "confirmation_test_question_id" UUID NOT NULL,
    "selected_answer_index" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "confirmation_test_answers_pkey" PRIMARY KEY ("attempt_id", "confirmation_test_question_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "confirmation_test_weeks_week_key_key" ON "confirmation_test_weeks"("week_key");
CREATE INDEX "confirmation_test_weeks_starts_at_idx" ON "confirmation_test_weeks"("starts_at" DESC);
CREATE UNIQUE INDEX "confirmation_test_questions_confirmation_test_week_id_order_key" ON "confirmation_test_questions"("confirmation_test_week_id", "order");
CREATE UNIQUE INDEX "confirmation_test_questions_confirmation_test_week_id_question_revision_id_key" ON "confirmation_test_questions"("confirmation_test_week_id", "question_revision_id");
CREATE INDEX "confirmation_test_questions_question_revision_id_idx" ON "confirmation_test_questions"("question_revision_id");
CREATE UNIQUE INDEX "confirmation_test_attempts_confirmation_test_week_id_user_id_key" ON "confirmation_test_attempts"("confirmation_test_week_id", "user_id");
CREATE INDEX "confirmation_test_attempts_user_id_submitted_at_idx" ON "confirmation_test_attempts"("user_id", "submitted_at" DESC);
CREATE INDEX "confirmation_test_attempts_status_updated_at_idx" ON "confirmation_test_attempts"("status", "updated_at");
CREATE INDEX "confirmation_test_answers_confirmation_test_question_id_idx" ON "confirmation_test_answers"("confirmation_test_question_id");

-- AddForeignKey
ALTER TABLE "confirmation_test_questions" ADD CONSTRAINT "confirmation_test_questions_confirmation_test_week_id_fkey" FOREIGN KEY ("confirmation_test_week_id") REFERENCES "confirmation_test_weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "confirmation_test_questions" ADD CONSTRAINT "confirmation_test_questions_question_revision_id_fkey" FOREIGN KEY ("question_revision_id") REFERENCES "question_revisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "confirmation_test_attempts" ADD CONSTRAINT "confirmation_test_attempts_confirmation_test_week_id_fkey" FOREIGN KEY ("confirmation_test_week_id") REFERENCES "confirmation_test_weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "confirmation_test_attempts" ADD CONSTRAINT "confirmation_test_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "confirmation_test_answers" ADD CONSTRAINT "confirmation_test_answers_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "confirmation_test_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "confirmation_test_answers" ADD CONSTRAINT "confirmation_test_answers_confirmation_test_question_id_fkey" FOREIGN KEY ("confirmation_test_question_id") REFERENCES "confirmation_test_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- クライアントロールからの直接アクセスを許可せず、Netlify Functions + Prisma経由に限定する。
ALTER TABLE "confirmation_test_weeks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "confirmation_test_questions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "confirmation_test_attempts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "confirmation_test_answers" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "confirmation_test_weeks" FROM anon, authenticated;
REVOKE ALL ON TABLE "confirmation_test_questions" FROM anon, authenticated;
REVOKE ALL ON TABLE "confirmation_test_attempts" FROM anon, authenticated;
REVOKE ALL ON TABLE "confirmation_test_answers" FROM anon, authenticated;
