-- Deshace supabase/migrations/20261128120000_desafio_y_duelos.sql.
-- Borra solo lo que agregó esa migración; no toca nada de la base original.
-- Ojo: las monedas que ya se ganaron con el desafío o los duelos quedan en
-- el saldo de cada jugador (monedas_jugador), porque esa tabla es original.

drop function if exists public.ranking_duelos();
drop function if exists public.finalizar_duelo(uuid, integer[]);
drop function if exists public.unirse_duelo(uuid);
drop function if exists public.crear_duelo(integer);
drop function if exists public.ranking_desafio(date);
drop function if exists public.finalizar_desafio(uuid, integer[]);
drop function if exists public.iniciar_desafio();
drop function if exists public.tablero_del_dia();

drop table if exists public.resultados_duelo;
drop table if exists public.duelos;
drop table if exists public.resultados_desafio;
drop table if exists public.rondas_desafio;
drop table if exists public.desafios_diarios;

drop schema if exists juego_interno cascade;
