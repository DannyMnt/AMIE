set -e

echo "[1/6] Creating conda environment…"
conda env create -f environment.yml || conda env update -f environment.yml

echo "[2/6] Fixing OpenMP symlinks (macOS)…"
if [[ "$OSTYPE" == "darwin"* ]]; then
    ENV_PREFIX=$(conda info --envs | grep amie-v2 | awk '{print $NF}')
    LIBOMP="$ENV_PREFIX/lib/libomp.dylib"
    for pkg in torch functorch ctranslate2; do
        TARGET=$(find "$ENV_PREFIX/lib/python3.11/site-packages/$pkg" -name "libiomp5.dylib" 2>/dev/null | head -1)
        [ -n "$TARGET" ] && ln -sf "$LIBOMP" "$TARGET" && echo "  linked $TARGET"
    done
fi

echo "[3/6] Downloading spaCy model (400 MB)…"
conda run -n amie-v2 python -m spacy download en_core_web_lg

echo "[4/6] Checking Ollama…"
if ! command -v ollama &>/dev/null; then
    echo "  ! Please install Ollama from https://ollama.com and re-run this script."
    exit 1
fi

echo "[5/6] Pulling qwen2.5:7b model (4.7 GB, this takes a while)…"
ollama pull qwen2.5:7b

echo "[6/6] Installing frontend dependencies…"
cd frontend && npm install && cd ..

echo
echo "✅ Setup complete."
echo "To run:"
echo "  1. Backend (also starts Ollama):   conda activate amie-v2 && cd backend && python main.py"
echo "  2. Frontend:                       cd frontend && npm run dev:electron"