CREATE TABLE "public"."profiles" (
    "id" UUID NOT NULL,
    "display_name" VARCHAR(50) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "public"."profiles"
ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_select_own"
ON "public"."profiles"
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) = "id");

CREATE POLICY "profiles_update_own"
ON "public"."profiles"
FOR UPDATE
TO authenticated
USING ((SELECT auth.uid()) = "id")
WITH CHECK ((SELECT auth.uid()) = "id");

GRANT SELECT, UPDATE
ON TABLE "public"."profiles"
TO authenticated;

REVOKE ALL
ON TABLE "public"."profiles"
FROM anon;

CREATE OR REPLACE FUNCTION "public"."set_profiles_updated_at"()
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

CREATE TRIGGER "profiles_set_updated_at"
BEFORE UPDATE ON "public"."profiles"
FOR EACH ROW
EXECUTE FUNCTION "public"."set_profiles_updated_at"();

CREATE OR REPLACE FUNCTION "public"."handle_new_user"()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO "public"."profiles" (
    "id",
    "display_name"
  )
  VALUES (
    NEW.id,
    LEFT(
      COALESCE(
        NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'display_name'), ''),
        NULLIF(SPLIT_PART(COALESCE(NEW.email, ''), '@', 1), ''),
        'ユーザー'
      ),
      50
    )
  )
  ON CONFLICT ("id") DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "on_auth_user_created"
AFTER INSERT ON "auth"."users"
FOR EACH ROW
EXECUTE FUNCTION "public"."handle_new_user"();

CREATE OR REPLACE FUNCTION "public"."handle_deleted_user"()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM "public"."profiles"
  WHERE "id" = OLD.id;

  RETURN OLD;
END;
$$;

CREATE TRIGGER "on_auth_user_deleted"
AFTER DELETE ON "auth"."users"
FOR EACH ROW
EXECUTE FUNCTION "public"."handle_deleted_user"();
