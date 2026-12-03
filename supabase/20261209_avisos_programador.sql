-- Programador de los avisos: cada 10 minutos Supabase llama a la web, que envía los que toquen.
-- Se ejecuta DESPUÉS de desplegar la web y de aplicar 20261209_avisos.sql.
-- Vercel en el plan gratuito solo permite tareas una vez al día, y el aviso de "1 hora antes" necesita más.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Si ya existía, se sustituye.
select cron.unschedule(jobid) from cron.job where jobname = 'avisos-visitas';

select cron.schedule(
  'avisos-visitas',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := 'https://medicionesdatum.es/api/cron/avisos',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select valor from public.push_config where clave = 'cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
