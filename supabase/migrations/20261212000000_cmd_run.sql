-- Standby CMD: owner console queues cmd.run, agent executes in cmd.exe on its own enrolled device.
alter table public.device_commands
  drop constraint if exists device_commands_kind_check;

alter table public.device_commands
  add constraint device_commands_kind_check
  check (kind in (
    'fs.roots', 'fs.list', 'fs.read', 'fs.write', 'fs.stage',
    'fs.mkdir', 'fs.delete', 'fs.copy', 'fs.move',
    'remote.setup', 'cmd.run'
  ));
