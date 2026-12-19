-- Adiciona quadros metálicos / QGBT com barramento de cobre para disjuntores caixa moldada (> 100A)
insert into public.engineering_catalog_items (category, item_key, name, unit, spec, price_brl, sort_order)
values
  ('quadro', 'quadro:qgbt_250', 'Quadro Metálico / QGBT c/ Barramento de Cobre até 250A', 'un', '{"max_amps":250,"type":"qgbt"}'::jsonb, 1850.00, 60),
  ('quadro', 'quadro:qgbt_400', 'Quadro Metálico / QGBT c/ Barramento de Cobre até 400A', 'un', '{"max_amps":400,"type":"qgbt"}'::jsonb, 2950.00, 70),
  ('quadro', 'quadro:qgbt_630', 'Quadro Metálico / QGBT c/ Barramento de Cobre até 630A', 'un', '{"max_amps":630,"type":"qgbt"}'::jsonb, 4400.00, 80)
on conflict (item_key) do nothing;
