-- Server code saves data with the service role, where auth.uid() is null.
-- Keep the acting user (written by the app into updated_by / created_by) in the audit trail.

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;

create or replace function write_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_new jsonb; v_id text; v_actor uuid;
begin
  if tg_op in ('UPDATE','DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT','UPDATE') then v_new := to_jsonb(new); end if;
  v_id := coalesce(v_new->>'id', v_old->>'id');
  v_actor := coalesce(
    auth.uid(),
    nullif(v_new->>'updated_by', '')::uuid,
    nullif(v_new->>'created_by', '')::uuid,
    nullif(v_old->>'updated_by', '')::uuid
  );
  insert into audit_logs(actor, table_name, row_id, action, old_data, new_data)
  values (v_actor, tg_table_name, v_id, tg_op, v_old, v_new);
  return coalesce(new, old);
end $$;
