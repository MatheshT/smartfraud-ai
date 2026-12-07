.PHONY: help setup-backend train-ml run-backend run-frontend test-backend test-frontend build-frontend docker-up docker-down

help:
	@echo "SmartFraud AI targets:"
	@echo "  train-ml       - Generate 20k synthetic events & train v1.0.0 ML bundle"
	@echo "  run-backend    - Start FastAPI backend on port 8000"
	@echo "  run-frontend   - Start Vite frontend on port 5173"
	@echo "  test-backend   - Run Pytest backend & ML suite"
	@echo "  test-frontend  - Run TypeScript check, Vitest & Vite build"
	@echo "  docker-up      - Start PostgreSQL, Redis, Backend & Frontend via Docker Compose"

train-ml:
	cd backend && .venv/Scripts/python -m ml.train --version v1.0.0 --seed 42 --events 20000

run-backend:
	cd backend && .venv/Scripts/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

run-frontend:
	cd frontend && npm run dev

test-backend:
	cd backend && .venv/Scripts/python -m pytest -v

test-frontend:
	cd frontend && npm run lint && npm test && npm run build

docker-up:
	docker compose up --build -d

docker-down:
	docker compose down
