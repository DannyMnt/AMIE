## Setup
git clone <repo-url> amie
cd amie
chmod +x setup.sh && ./setup.sh

## Run (two terminals)

# Terminal 1 — backend (starts Ollama automatically)
conda activate amie-v2
cd backend
python main.py

# Terminal 2 — frontend
cd frontend
npm run dev:electron

## Troubleshooting
"Ollama not found" → install from https://ollama.com and re-run setup.sh
Port 8000 in use → close other apps using it