-- Lock the trigger function's search path; anon users never call save_document.
alter function public.touch_document() set search_path = public;
revoke execute on function public.save_document(jsonb) from anon;
