-- =====================================================================
-- Teacher Remove + Bulk Excel Upload RPCs (+ remove default demo teachers)
-- Run this in Supabase Dashboard → SQL Editor → New Query → Run
-- =====================================================================

-- 1. Remove default seeded teachers (T-101 to T-104)
delete from public.teachers
where teacher_code in ('T-101', 'T-102', 'T-103', 'T-104');

-- 2. RPC: Delete any teacher account (cascades their submissions & marks)
create or replace function public.delete_teacher_account(p_teacher_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  delete from public.teachers where id = p_teacher_id;
  return found;
end;
$$;

-- 3. RPC: Reset a teacher's password
create or replace function public.reset_teacher_password(
  p_teacher_id uuid,
  p_new_password text
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  update public.teachers
  set password_hash = crypt(p_new_password, gen_salt('bf'))
  where id = p_teacher_id;
  return found;
end;
$$;

-- 4. RPC: Bulk insert/update teachers from Excel upload
create or replace function public.bulk_upsert_teachers(p_teachers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  item jsonb;
  v_code text;
  v_exists boolean;
  v_inserted int := 0;
  v_updated int := 0;
begin
  for item in select * from jsonb_array_elements(p_teachers)
  loop
    v_code := upper(trim(coalesce(item->>'teacher_code', '')));
    if v_code = '' or coalesce(trim(item->>'full_name'), '') = '' then
      continue;
    end if;

    select exists(
      select 1 from public.teachers where upper(teacher_code) = v_code
    ) into v_exists;

    insert into public.teachers (
      teacher_code,
      full_name,
      password_hash,
      assigned_class,
      assigned_subject,
      max_marks,
      passing_marks,
      is_active
    )
    values (
      v_code,
      trim(item->>'full_name'),
      crypt(coalesce(nullif(item->>'password', ''), 'ChangeMe123'), gen_salt('bf')),
      coalesce(nullif(trim(item->>'assigned_class'), ''), 'Part 1 - FSC Pre Engg (Boys)'),
      coalesce(nullif(trim(item->>'assigned_subject'), ''), 'General'),
      coalesce((item->>'max_marks')::int, 50),
      coalesce((item->>'passing_marks')::int, 17),
      true
    )
    on conflict (teacher_code) do update set
      full_name = excluded.full_name,
      password_hash = excluded.password_hash,
      assigned_class = excluded.assigned_class,
      assigned_subject = excluded.assigned_subject,
      max_marks = excluded.max_marks,
      passing_marks = excluded.passing_marks,
      is_active = true;

    if v_exists then
      v_updated := v_updated + 1;
    else
      v_inserted := v_inserted + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'inserted', v_inserted,
    'updated', v_updated,
    'total', v_inserted + v_updated
  );
end;
$$;

grant execute on function public.delete_teacher_account(uuid) to anon, authenticated;
grant execute on function public.reset_teacher_password(uuid, text) to anon, authenticated;
grant execute on function public.bulk_upsert_teachers(jsonb) to anon, authenticated;
