# Setup and troubleshooting

Run every command from the repo root.

## Install (once per clone, about 2 minutes)

```bash
# Node, where all the project's scripts and hooks look for it
mkdir -p closet-agent/.tools/node
os=$(uname -s | tr A-Z a-z); arch=$(uname -m | sed 's/x86_64/x64/; s/aarch64/arm64/')
curl -fsSL "https://nodejs.org/dist/v26.13.1/node-v26.13.1-$os-$arch.tar.gz" | tar -xz --strip-components=1 -C closet-agent/.tools/node

# Packages (the two settings skip big downloads the app doesn't need), then a browser with its Linux libraries
export PATH="$PWD/closet-agent/.tools/node/bin:$PATH" PUPPETEER_SKIP_DOWNLOAD=1 ONNXRUNTIME_NODE_INSTALL=skip
(cd closet-agent/web && npm ci --no-audit --no-fund && npx playwright install --with-deps --no-shell chromium)
```

On a Mac with Google Chrome, skip the `playwright install` part: `launch` uses the installed Chrome.

If a download is blocked:

- **nodejs.org:** if `node -v` shows 22.18 or newer, use it:
  `mkdir -p closet-agent/.tools/node/bin && ln -sf "$(command -v node)" "$(command -v npm)" "$(command -v npx)" closet-agent/.tools/node/bin/`
- **the browser:** `launch` also finds an installed `google-chrome` or `chromium`. For another one, put
  `CHROME=/path/to/chrome` in front of the launch command.

Python, only for `pipeline/` (3.10 or newer):

```bash
python3 -m venv closet-agent/.venv && closet-agent/.venv/bin/pip install -q -r closet-agent/pipeline/requirements.txt
```

Cropping to the person needs a local model. Without it, the collage uses the whole photo. The fake photo has no person,
so there it only proves that the model runs. Download it before launching:

```bash
mkdir -p closet-agent/web/.models && curl -fsSL -o closet-agent/web/.models/u2netp.onnx https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx
```

## If something goes wrong

| Symptom                                                    | Fix                                                                                                            |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `port 3123 is taken`                                       | `APP_PORT=4123 CDP_PORT=9433 CLAUDE_PORT=4125 bash …/verify.sh launch`                                         |
| `another run is up`                                        | If it is yours, `verify.sh cleanup`. If another session started it, wait                                       |
| `no run at …/latest`                                       | The app isn't launched                                                                                         |
| `no ps` or `no pgrep`                                      | `apt-get install -y procps`                                                                                    |
| `no button named …`                                        | The error lists the names on the page: pick one                                                                |
| `fake-claude: no answer for a schema` in `logs/claude.log` | The change asks Claude something new: add an answer in `scripts/fake-claude.mjs`                               |
| `database/pglite missing` (`--real`)                       | On the user's Mac, ask the user to run `node scripts/sqlite-to-pglite.mts` in `web/`. Elsewhere, use fake data |
