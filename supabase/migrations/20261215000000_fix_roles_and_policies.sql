-- Security fixes: Drop user_roles self-insert, restrict role assignment to donor/hospital/bloodbank only, 
-- restrict blood_requests INSERT to hospital/bloodbank/admin, restrict notifications INSERT to hospital/bloodbank/admin,
-- restrict profiles SELECT to own profile or hospital/bloodbank/admin (protects phone numbers)

-- a) Drop policy "user_roles_insert_own" and revoke INSERT from authenticated role
DROP POLICY IF EXISTS "user_roles_insert_own" ON public.user_roles;
REVOKE INSERT ON public.user_roles FROM authenticated;

-- b) Replace handle_new_user to only accept 'donor', 'hospital', or 'bloodbank' from raw_user_meta_data
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  requested_role public.app_role;
BEGIN
  INSERT INTO public.profiles (user_id, full_name, city, phone, blood_group)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name',''),
    NEW.raw_user_meta_data->>'city',
    NEW.raw_user_meta_data->>'phone',
    CASE WHEN NEW.raw_user_meta_data->>'blood_group' IS NULL OR NEW.raw_user_meta_data->>'blood_group' = '' THEN NULL
         ELSE (NEW.raw_user_meta_data->>'blood_group')::public.blood_type END
  ) ON CONFLICT (user_id) DO NOTHING;

  -- Only accept 'donor', 'hospital', or 'bloodbank' from raw_user_meta_data; fallback to 'donor' for anything else including 'admin'
  requested_role := (NEW.raw_user_meta_data->>'role')::text;
  IF requested_role NOT IN ('donor', 'hospital', 'bloodbank') THEN
    requested_role := 'donor';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, requested_role::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END; $$;

-- c) Restrict INSERT on blood_requests to require auth.uid() = requester_id AND role is hospital, bloodbank or admin
DROP POLICY IF EXISTS "requests_insert_own" ON public.blood_requests;
CREATE POLICY "requests_insert_hospital_bloodbank_admin" ON public.blood_requests FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = requester_id AND (public.has_role(auth.uid(),'hospital') OR public.has_role(auth.uid(),'bloodbank') OR public.has_role(auth.uid(),'admin')));

-- d) Restrict INSERT on notifications to users with role hospital, bloodbank or admin
DROP POLICY IF EXISTS "notifications_insert_any" ON public.notifications;
CREATE POLICY "notifications_insert_hospital_bloodbank_admin" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(),'hospital') OR public.has_role(auth.uid(),'bloodbank') OR public.has_role(auth.uid(),'admin'));

-- e) Restrict SELECT on profiles to own profile or hospital/bloodbank/admin (protects phone numbers)
DROP POLICY IF EXISTS "profiles_select_all" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(),'hospital') OR public.has_role(auth.uid(),'bloodbank') OR public.has_role(auth.uid(),'admin'));
