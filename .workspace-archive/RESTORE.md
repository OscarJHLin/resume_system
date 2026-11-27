# Screened local workspace snapshot

Clone the `archive/workspace-20261127-04-01a21ad3` branch of this private repository. The exact commit and file index are in `catalog.json` and `files.jsonl`.

Download the release assets. Verify checksums with SHA256SUMS, then extract each tar.zst file into a new directory with zstd and tar. The files in archive manifests supplement the Git branch. Review the paths before copying them into an existing worktree.

Local Git metadata, credentials, personal data, and files that could not be verified are excluded.
