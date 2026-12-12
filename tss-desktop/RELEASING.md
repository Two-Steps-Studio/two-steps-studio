# Releasing the desktop app

The app lives in `tss-desktop/` and is built with Tauri 2. The window opens https://twostepsstudio.gg (decision 11), so most changes ship with the website. A new installer is only needed when the Rust code, icons or Tauri settings change.

## One-time setup: the update signing key

Updates are signed. The app only installs an update signed with the matching key.

The key was generated on 2026-12-12 and its public half is already in `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`. The private key and its password were handed to kenic; keep a copy somewhere safe. If they are lost, installed apps can no longer update themselves, and a new key means every user reinstalls once.

The release workflow needs three repository secrets under Settings -> Secrets and variables -> Actions:
- `TAURI_SIGNING_PRIVATE_KEY`: the contents of the private key file.
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: its password.
- `NEXT_PUBLIC_SUPABASE_URL`: the site's Supabase URL. Games are downloaded only from that host.

To replace the key: `cd tss-desktop && npx tauri signer generate -w ~/.tauri/tss-desktop.key`, put the `.pub` contents into `plugins.updater.pubkey`, and update both key secrets.

## A release

1. Set the same version in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `package.json`. Then add a `## <version>` section to `CHANGELOG.md`.
2. Tag and push the version:
   `git tag desktop-v2.0.0 && git push origin desktop-v2.0.0`
3. `.github/workflows/desktop-release.yml` builds the Windows and Linux installers and creates a draft GitHub release with `latest.json`.
4. Check the draft, then publish it. Once it is published:
   - the apps see the update, because `latest.json` is read from the newest release;
   - /download offers its installers within 10 minutes (the site reads the newest `desktop-v*` release from GitHub).

## Local build

```
cd tss-desktop && npm ci && npx tauri build
```

This builds without updater files, so it needs no key. A debug build can open a local site: `TSS_SITE_URL=http://localhost:5800 npx tauri dev`.

If the local server sends HSTS, WebKit (Linux) switches every later request to https, and the page loads without its CSS or scripts. The production site is https, so this does not happen there.
