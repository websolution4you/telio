-- ==============================================================================
-- Atómové uvoľnenie a rozdelenie pod-slotu hráča (Admin & NTC Tím)
-- Zaručuje 0 ms okno pre nechcený double-booking zvyšných častí rezervácie.
-- Spustite jednorazovo v Supabase SQL Editore.
-- ==============================================================================

begin;

create or replace function public.ntc_release_booking_subslot(
    p_tenant_id uuid,
    p_booking_id uuid,
    p_release_start timestamptz,
    p_release_end timestamptz,
    p_left_notes text default null,
    p_right_notes text default null,
    p_cancelled_notes text default null
)
returns table (
    id uuid,
    court_id text,
    sport text,
    customer_name text,
    start_at timestamptz,
    end_at timestamptz,
    status text,
    notes text,
    user_id uuid,
    price_eur numeric
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_booking public.bookings%rowtype;
    v_orig_start timestamptz;
    v_orig_end timestamptz;
    v_right_id uuid;
begin
    if p_release_start is null or p_release_end is null or p_release_end <= p_release_start then
        raise exception 'Neplatný uvoľňovaný časový interval.';
    end if;

    -- 1. Zamkneme cieľový riadok rezervácie (FOR UPDATE) v rámci transakcie
    select b.*
    into v_booking
    from public.bookings b
    where b.id = p_booking_id
      and b.tenant_id = p_tenant_id
    for update;

    if not found then
        raise exception 'Rezervácia sa nenašla.';
    end if;

    -- Transakčný zámok na konkrétny kurt (zabráni súbežným operáciám na tom istom kurte)
    perform pg_advisory_xact_lock(hashtext(p_tenant_id::text || ':' || coalesce(v_booking.court_id, '')));

    if v_booking.status <> 'blocked' then
        raise exception 'Uvoľňovať pod-sloty hráčov je povolené iba na interných blokáciách (status = blocked).';
    end if;

    v_orig_start := v_booking.start_at;
    v_orig_end := v_booking.end_at;

    if p_release_start < v_orig_start or p_release_end > v_orig_end then
        raise exception 'Uvoľňovaný čas je mimo hraníc pôvodnej rezervácie.';
    end if;

    -- PRÍPAD D: Uvoľňuje sa celý rozsah rezervácie -> označíme ako cancelled
    if p_release_start = v_orig_start and p_release_end = v_orig_end then
        update public.bookings b
        set status = 'cancelled',
            notes = coalesce(p_cancelled_notes, b.notes)
        where b.id = v_booking.id;

        return;
    end if;

    -- PRÍPAD B: Uvoľnenie zo začiatku (napr. 09:00-12:00 z 09:00-17:00 -> zostane 12:00-17:00)
    if p_release_start = v_orig_start and p_release_end < v_orig_end then
        update public.bookings b
        set start_at = p_release_end,
            notes = coalesce(p_right_notes, b.notes)
        where b.id = v_booking.id;

        return query
        select b.id, b.court_id, b.sport, b.customer_name, b.start_at, b.end_at, b.status, b.notes, b.user_id, b.price_eur
        from public.bookings b
        where b.id = v_booking.id;
        return;
    end if;

    -- PRÍPAD C: Uvoľnenie z konca (napr. 14:00-17:00 z 09:00-17:00 -> zostane 09:00-14:00)
    if p_release_start > v_orig_start and p_release_end = v_orig_end then
        update public.bookings b
        set end_at = p_release_start,
            notes = coalesce(p_left_notes, b.notes)
        where b.id = v_booking.id;

        return query
        select b.id, b.court_id, b.sport, b.customer_name, b.start_at, b.end_at, b.status, b.notes, b.user_id, b.price_eur
        from public.bookings b
        where b.id = v_booking.id;
        return;
    end if;

    -- PRÍPAD A: Uvoľnenie uprostred -> SPLIT (napr. 09:00-17:00 mínus 12:00-14:00 -> 09:00-12:00 + 14:00-17:00)
    -- Najprv vložíme pravý blok (14:00-17:00) a v tej istej transakcii skrátime ľavý blok (09:00-12:00).
    insert into public.bookings (
        tenant_id,
        court_id,
        sport,
        customer_name,
        customer_phone,
        start_at,
        end_at,
        status,
        notes,
        user_id,
        price_eur
    )
    values (
        v_booking.tenant_id,
        v_booking.court_id,
        v_booking.sport,
        v_booking.customer_name,
        v_booking.customer_phone,
        p_release_end,
        v_orig_end,
        'blocked',
        coalesce(p_right_notes, v_booking.notes),
        v_booking.user_id,
        coalesce(v_booking.price_eur, 0.00)
    )
    returning bookings.id into v_right_id;

    update public.bookings b
    set end_at = p_release_start,
        notes = coalesce(p_left_notes, b.notes)
    where b.id = v_booking.id;

    return query
    select b.id, b.court_id, b.sport, b.customer_name, b.start_at, b.end_at, b.status, b.notes, b.user_id, b.price_eur
    from public.bookings b
    where b.id in (v_booking.id, v_right_id)
    order by b.start_at asc;
end;
$$;

-- Striktne uzavrieť priame volanie funkcie iba pre serverový service_role
revoke execute on function public.ntc_release_booking_subslot(uuid, uuid, timestamptz, timestamptz, text, text, text) from public;

do $$
begin
    if exists (select 1 from pg_roles where rolname = 'anon') then
        revoke execute on function public.ntc_release_booking_subslot(uuid, uuid, timestamptz, timestamptz, text, text, text) from anon;
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
        revoke execute on function public.ntc_release_booking_subslot(uuid, uuid, timestamptz, timestamptz, text, text, text) from authenticated;
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
        grant execute on function public.ntc_release_booking_subslot(uuid, uuid, timestamptz, timestamptz, text, text, text) to service_role;
    end if;
end;
$$;

commit;
