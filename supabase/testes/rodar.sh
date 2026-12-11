#!/bin/sh
# Testa o SQL num PostgreSQL local (16+) que simula o Supabase.
# Uso: PGHOST=/tmp PGPORT=5432 PGUSER=postgres sh supabase/testes/rodar.sh
set -e
cd "$(dirname "$0")"
psql -q -c "drop database if exists salao_teste" -c "create database salao_teste"
psql -q -d salao_teste -f simular_supabase.sql
psql -q -d salao_teste -v ON_ERROR_STOP=1 -f ../configurar.sql >/dev/null 2>&1
psql -q -d salao_teste -v ON_ERROR_STOP=1 -f ../configurar.sql >/dev/null 2>&1 && echo "configurar.sql roda duas vezes sem erro"
psql -q -d salao_teste -f fluxos_loja_pontos.sql
psql -q -d salao_teste -f fluxos_agenda.sql
