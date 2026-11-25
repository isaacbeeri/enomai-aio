# Workspace Rules — Enomai AIO (`geo-optiqa`)

## Mandatory Deployment Workflow for `geo-optiqa` (`enomai.com`)
- Whenever code changes are made in `geo-optiqa/`, they are **NOT** live on `enomai.com` until synced, committed, and pushed to `origin main` so Google Cloud Build deploys the Cloud Run service (`enomai-aio` in `us-central1` via `cloudbuild.yaml`).
- The OneDrive `geo-optiqa/` directory is not a Git repository; the Git repository lives at `C:\Users\isaac\.gemini\antigravity\scratch\geo-optiqa` (`https://github.com/isaacbeeri/enomai-aio.git`).
- **Always finish every `geo-optiqa` code change task by deploying**:
  1. Run syntax checks, relevant verification tests, and `npm run build` inside `geo-optiqa/`.
  2. Never leave temporary scripts or test artifacts inside `geo-optiqa/` (store temporary scripts in the conversation `scratch/` directory).
  3. Run `geo-optiqa/push.ps1` with a descriptive `-CommitMessage "..."` to robocopy changes from OneDrive `geo-optiqa/` to `C:\Users\isaac\.gemini\antigravity\scratch\geo-optiqa`, commit, and push to `origin main`.
  4. Confirm the `git push` succeeded and verify Google Cloud Build / Cloud Run deployment status (e.g., via `gcloud builds list` / `gcloud run services describe enomai-aio --region=us-central1`) when `gcloud` is available.