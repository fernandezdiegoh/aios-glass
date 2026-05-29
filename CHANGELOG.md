# Changelog

All notable changes to AIOS Glass are documented here. Format inspired by [Keep a Changelog](https://keepachangelog.com).

## [0.0.1] — Unreleased

### Added
- Project foundation: standalone VS Code / Antigravity extension (TypeScript), Foam declared as an `extensionDependency` (glass, not fork).
- **AIOS** activity-bar container.
- **Rituals** view (Phase 1 walking skeleton): discovers `/aios:*` commands at runtime from `plugins/aios/commands/`, groups by cadence (Daily / Weekly / Bi-weekly / Monthly / As needed), and launches each via native Claude Code in an integrated terminal. Commands declaring an `argument-hint` prompt for arguments first.
- `aiosGlass.frameworkPath` and `aiosGlass.claudeCommand` settings.
