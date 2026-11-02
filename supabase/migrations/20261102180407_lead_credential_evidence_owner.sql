-- Direct authenticated submissions may reference only their own canonical evidence path.
ALTER TABLE "credentials" ADD CONSTRAINT "credentials_evidence_owner_check" CHECK ("credentials"."evidence_path" is null or (
      char_length("credentials"."evidence_path") <= 1024
      and "credentials"."evidence_path" like "credentials"."user_id"::text || '/%'
      and "credentials"."evidence_path" !~ '/($|/)'
      and "credentials"."evidence_path" !~ '(^|/)\.{1,2}(/|$)'
      and position(':' in "credentials"."evidence_path") = 0
      and position(chr(92) in "credentials"."evidence_path") = 0
      and "credentials"."evidence_path" !~ '[%?#[:cntrl:]]'
    ));