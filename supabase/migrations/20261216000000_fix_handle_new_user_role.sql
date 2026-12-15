-- Invalid or missing role metadata falls back to donor.
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  requested_role text;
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

  requested_role := COALESCE(NULLIF(NEW.raw_user_meta_data->>'role',''), 'donor');
  IF requested_role NOT IN ('donor', 'hospital', 'bloodbank') THEN
    requested_role := 'donor';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, requested_role::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END; $$;
