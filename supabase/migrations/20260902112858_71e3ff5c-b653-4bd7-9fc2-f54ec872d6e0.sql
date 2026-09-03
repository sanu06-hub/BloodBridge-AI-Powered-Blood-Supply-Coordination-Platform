CREATE TYPE public.app_role AS ENUM ('donor','hospital','bloodbank','admin');
CREATE TYPE public.blood_type AS ENUM ('A+','A-','B+','B-','AB+','AB-','O+','O-');
CREATE TYPE public.urgency_level AS ENUM ('low','medium','high','critical');
CREATE TYPE public.request_status AS ENUM ('open','matched','fulfilled','cancelled');

CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql SET search_path = public;

CREATE TABLE public.profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  blood_group public.blood_type,
  city TEXT,
  phone TEXT,
  organization TEXT,
  last_donation_date DATE,
  is_available BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.user_roles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT, INSERT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_roles_select_all" ON public.user_roles FOR SELECT TO authenticated USING (true);
CREATE POLICY "user_roles_insert_own" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, COALESCE(NULLIF(NEW.raw_user_meta_data->>'role',''), 'donor')::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE public.blood_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  requester_id UUID NOT NULL,
  patient_name TEXT NOT NULL,
  blood_group public.blood_type NOT NULL,
  units_needed INTEGER NOT NULL DEFAULT 1,
  urgency public.urgency_level NOT NULL DEFAULT 'medium',
  hospital_name TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  notes TEXT,
  status public.request_status NOT NULL DEFAULT 'open',
  ai_summary TEXT,
  ai_priority_score INTEGER,
  needed_by TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blood_requests TO authenticated;
GRANT ALL ON public.blood_requests TO service_role;
ALTER TABLE public.blood_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "requests_select_all" ON public.blood_requests FOR SELECT TO authenticated USING (true);
CREATE POLICY "requests_insert_own" ON public.blood_requests FOR INSERT TO authenticated WITH CHECK (auth.uid() = requester_id);
CREATE POLICY "requests_update_own" ON public.blood_requests FOR UPDATE TO authenticated USING (auth.uid() = requester_id OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "requests_delete_own" ON public.blood_requests FOR DELETE TO authenticated USING (auth.uid() = requester_id OR public.has_role(auth.uid(),'admin'));
CREATE TRIGGER blood_requests_updated_at BEFORE UPDATE ON public.blood_requests FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.blood_inventory (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  bank_name TEXT NOT NULL,
  city TEXT NOT NULL,
  blood_group public.blood_type NOT NULL,
  units INTEGER NOT NULL DEFAULT 0,
  managed_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (bank_name, blood_group)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blood_inventory TO authenticated;
GRANT ALL ON public.blood_inventory TO service_role;
ALTER TABLE public.blood_inventory ENABLE ROW LEVEL SECURITY;
CREATE POLICY "inventory_select_all" ON public.blood_inventory FOR SELECT TO authenticated USING (true);
CREATE POLICY "inventory_write_bank" ON public.blood_inventory FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'bloodbank') OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "inventory_update_bank" ON public.blood_inventory FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'bloodbank') OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "inventory_delete_bank" ON public.blood_inventory FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER blood_inventory_updated_at BEFORE UPDATE ON public.blood_inventory FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.blood_drives (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  organizer TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  event_date TIMESTAMPTZ NOT NULL,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blood_drives TO authenticated;
GRANT ALL ON public.blood_drives TO service_role;
ALTER TABLE public.blood_drives ENABLE ROW LEVEL SECURITY;
CREATE POLICY "drives_select_all" ON public.blood_drives FOR SELECT TO authenticated USING (true);
CREATE POLICY "drives_insert_staff" ON public.blood_drives FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'bloodbank') OR public.has_role(auth.uid(),'hospital') OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "drives_update_own" ON public.blood_drives FOR UPDATE TO authenticated USING (auth.uid() = created_by OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.appointments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  donor_id UUID NOT NULL,
  request_id UUID REFERENCES public.blood_requests(id) ON DELETE SET NULL,
  drive_id UUID REFERENCES public.blood_drives(id) ON DELETE SET NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  location TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.appointments TO authenticated;
GRANT ALL ON public.appointments TO service_role;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "appointments_select_own" ON public.appointments FOR SELECT TO authenticated USING (auth.uid() = donor_id OR public.has_role(auth.uid(),'hospital') OR public.has_role(auth.uid(),'bloodbank') OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "appointments_insert_own" ON public.appointments FOR INSERT TO authenticated WITH CHECK (auth.uid() = donor_id);
CREATE POLICY "appointments_update_own" ON public.appointments FOR UPDATE TO authenticated USING (auth.uid() = donor_id);
CREATE POLICY "appointments_delete_own" ON public.appointments FOR DELETE TO authenticated USING (auth.uid() = donor_id);
CREATE TRIGGER appointments_updated_at BEFORE UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  request_id UUID REFERENCES public.blood_requests(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "notifications_select_own" ON public.notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "notifications_insert_any" ON public.notifications FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "notifications_update_own" ON public.notifications FOR UPDATE TO authenticated USING (auth.uid() = user_id);

ALTER PUBLICATION supabase_realtime ADD TABLE public.blood_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.blood_inventory;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

INSERT INTO public.blood_inventory (bank_name, city, blood_group, units) VALUES
 ('City Central Blood Bank','Pune','A+',24),
 ('City Central Blood Bank','Pune','A-',6),
 ('City Central Blood Bank','Pune','B+',18),
 ('City Central Blood Bank','Pune','B-',3),
 ('City Central Blood Bank','Pune','AB+',9),
 ('City Central Blood Bank','Pune','AB-',1),
 ('City Central Blood Bank','Pune','O+',31),
 ('City Central Blood Bank','Pune','O-',4),
 ('Sahyadri Blood Centre','Mumbai','A+',12),
 ('Sahyadri Blood Centre','Mumbai','O-',2),
 ('Sahyadri Blood Centre','Mumbai','AB-',0),
 ('Sahyadri Blood Centre','Mumbai','B+',15);

INSERT INTO public.blood_drives (title, organizer, location, city, event_date) VALUES
 ('Community Blood Drive','City Central Blood Bank','Shivaji Nagar Community Hall','Pune', now() + interval '9 days'),
 ('Corporate Donor Camp','Sahyadri Blood Centre','Andheri Tech Park','Mumbai', now() + interval '16 days');

INSERT INTO public.blood_requests (requester_id, patient_name, blood_group, units_needed, urgency, hospital_name, city, notes, status, ai_summary, ai_priority_score, needed_by) VALUES
 ('00000000-0000-0000-0000-000000000000','Patient R. Kulkarni','AB-',2,'critical','Ruby Hall Clinic','Pune','Post-surgical bleeding, rare type needed immediately.','open','Critical rare-type shortage: AB- stock is nearly empty city-wide. Expand donor radius and alert AB-/O- donors now.',97, now() + interval '6 hours'),
 ('00000000-0000-0000-0000-000000000000','Patient S. Nair','O-',3,'high','KEM Hospital','Mumbai','Trauma case, universal donor units required.','open','High urgency trauma case; O- units low in Mumbai. Coordinate transfer from Pune stock.',88, now() + interval '1 day'),
 ('00000000-0000-0000-0000-000000000000','Patient A. Deshmukh','B+',1,'medium','Sassoon Hospital','Pune','Scheduled transfusion for anaemia patient.','matched','Routine scheduled transfusion, adequate B+ stock available locally.',42, now() + interval '4 days');