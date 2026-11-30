-- Brand tagline changed to "Turn insight into action."
alter table public.org_settings alter column tagline set default 'Turn insight into action.';
update public.org_settings set tagline = 'Turn insight into action.' where tagline = 'Turn insight into impact.';
