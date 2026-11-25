# Workspace Rules — Enomai AIO (`geo-optiqa`)

## Mandatory Deployment Workflow for `geo-optiqa` (`enomai.com`)
- Whenever code changes are made in `geo-optiqa/`, they are **NOT** live on `enomai.com` until synced, committed, and pushed to `origin main` so Google Cloud Build deploys the Cloud Run service (`enomai-aio` in `us-central1`, GCP project `oia-anti`, via `cloudbuild.yaml`).
- The OneDrive `geo-optiqa/` directory is not a Git repository; the Git repository lives at `C:\Users\isaac\.gemini\antigravity\scratch\geo-optiqa` (`https://github.com/isaacbeeri/enomai-aio.git`).
- **Always finish every `geo-optiqa` code change task by deploying**:
  1. Run syntax checks, relevant verification tests, and `npm run build` inside `geo-optiqa/`.
  2. Never leave temporary scripts or test artifacts inside `geo-optiqa/` (store temporary scripts in the conversation `scratch/` directory).
  3. Sync and commit via `geo-optiqa/push.ps1 -CommitMessage "..."`, and push `origin main` (running `git push` outside the sandbox if sandbox TLS/network blocks `github.com`).
  4. Verify Google Cloud Build (`gcloud builds list --project=oia-anti`) and Cloud Run (`enomai-aio`, `us-central1`) plus `https://enomai.com` serve the updated revision.