# Who owns what

Three workstreams, run in separate Claude sessions. Each one commits only inside its own folders, pulls before every push (`git pull --rebase`), and never force-pushes main.

- **Contracts** (`contracts/`): session uhi11-90. Brief: [contracts.md](contracts.md).
- **Backend** (`backend/`, today `demo/`): session uhi11-90. Brief: [backend.md](backend.md).
- **Frontend** (`web/` for the Next.js app, `design/` for the prototype and design passes): session uhi11-52.

Shared files (`PRD.md`, `docs/`) change only by small, separate commits, with the reason in the message.

## The handoff between them

- `contracts/deployments/<network>.json`: every address, the pool id, the day length and the start time. The frontend and the backend read only this file for addresses.
- `contracts/abi/*.json`: plain ABI arrays exported from `forge build` (out/ is gitignored, so these are committed).
- If an interface changes (a function, an event, a deployment field), add a dated line to `docs/briefs/CHANGES.md` in the same push. The sessions run on different accounts and cannot message each other, so this file is the channel. Read it after every pull.

## Rules for everyone

- No secret ever enters git: private keys and RPC keys live in `.env` (gitignored). Commit an `.env.example` with empty values.
- The repo is public (from 29 Nov 2026). Keys, RPC keys and `.env` values still never leave this machine.
- `forge test` stays green on main (24 tests on 28 Nov 2026).
