#!/bin/bash
set -e

echo "Setting up development environment..."

# -------------------------
# PostgreSQL
# -------------------------

echo "Configuring PostgreSQL..."

service postgresql start

until pg_isready -q; do
    sleep 1
done

su postgres -c "psql -c \"ALTER USER postgres PASSWORD 'postgres'\""

su postgres -c "createdb nailbook" 2>/dev/null || true

echo "PostgreSQL is ready."

# -------------------------
# Redis
# -------------------------

echo "Configuring Redis..."

service redis-server start

until redis-cli ping 2>/dev/null | grep -q PONG; do
    sleep 1
done

echo "Redis is ready."

# -------------------------
# Verification
# -------------------------

echo "Checking services..."

pg_isready

redis-cli ping

echo "Development environment ready!"
