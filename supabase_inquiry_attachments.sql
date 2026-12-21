-- Run once in the Supabase SQL Editor before deploying the attachment function.
-- Files are private. Only the Edge Function uses the service role to access them.
BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'inquiry-attachments',
    'inquiry-attachments',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

DO $block$
BEGIN
    IF EXISTS (
        SELECT 1 FROM storage.buckets WHERE id = 'inquiry-attachments' AND public IS TRUE
    ) THEN
        RAISE EXCEPTION 'inquiry-attachments must be a private bucket';
    END IF;
END;
$block$;

UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'application/pdf']
WHERE id = 'inquiry-attachments';

-- Prevent client roles from accessing this bucket even if other storage policies
-- grant broad access. The Edge Function uses the service role.
DROP POLICY IF EXISTS inquiry_attachments_private ON storage.objects;
CREATE POLICY inquiry_attachments_private ON storage.objects
    AS RESTRICTIVE FOR ALL TO anon, authenticated
    USING (bucket_id <> 'inquiry-attachments')
    WITH CHECK (bucket_id <> 'inquiry-attachments');

CREATE TABLE IF NOT EXISTS public.inquiry_attachment_files (
    inquiry_code text PRIMARY KEY,
    object_path text NOT NULL UNIQUE,
    original_name text NOT NULL,
    content_type text NOT NULL,
    byte_size integer NOT NULL CHECK (byte_size > 0 AND byte_size <= 5242880),
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.inquiry_attachment_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inquiry_attachment_files FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.inquiry_attachment_files TO service_role;

CREATE SCHEMA IF NOT EXISTS inquiry_security;
REVOKE ALL ON SCHEMA inquiry_security FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS inquiry_security.attachment_attempts (
    client_hash text PRIMARY KEY,
    window_started_at timestamptz NOT NULL,
    attempts integer NOT NULL,
    updated_at timestamptz NOT NULL
);
ALTER TABLE inquiry_security.attachment_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON inquiry_security.attachment_attempts FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_inquiry_attachment_attempt(p_client_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, inquiry_security
AS $function$
DECLARE
    current_attempts integer;
BEGIN
    DELETE FROM inquiry_security.attachment_attempts
    WHERE updated_at < now() - interval '24 hours';

    INSERT INTO inquiry_security.attachment_attempts AS existing
        (client_hash, window_started_at, attempts, updated_at)
    VALUES (p_client_hash, now(), 1, now())
    ON CONFLICT (client_hash) DO UPDATE SET
        window_started_at = CASE WHEN existing.window_started_at <= now() - interval '15 minutes'
            THEN now() ELSE existing.window_started_at END,
        attempts = CASE WHEN existing.window_started_at <= now() - interval '15 minutes'
            THEN 1 ELSE least(existing.attempts + 1, 11) END,
        updated_at = now()
    RETURNING attempts INTO current_attempts;
    RETURN current_attempts <= 10;
END;
$function$;
REVOKE ALL ON FUNCTION public.consume_inquiry_attachment_attempt(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_inquiry_attachment_attempt(text) TO service_role;

COMMIT;
