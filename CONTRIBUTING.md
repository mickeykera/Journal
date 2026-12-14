# Contributing to Journal

Thanks for wanting to help make Journal a calmer, more private place for everyone. We welcome bug reports, feature ideas, design polish, and code contributions.

## How to contribute

1. **Fork the repo** and create a feature branch:
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Run the dev server**:
   ```bash
   npm run dev
   # Web app + sync server on http://localhost:3001
   ```

4. **Typecheck**:
   ```bash
   npm run typecheck
   ```

5. **Build & test**:
   ```bash
   npm run build
   npm test   # multi-device SQLite sync & API tests
   ```

6. **Commit with a clear message**:
   ```bash
   git commit -m "feat: add saved-links scrapbook"
   ```

7. **Push and open a Pull Request**.

## What we're looking for

- **Bug fixes** — especially around sync, passcode lock, and offline behavior
- **UI polish** — typography, spacing, motion, accessibility
- **New features** — entry filters, mood visualizations, export formats
- **Documentation** — README improvements, setup guides, screenshots

## Code style

- TypeScript strict mode
- Tailwind CSS v4 for styling
- Motion (Framer Motion) for animations
- Base UI for accessible primitives
- No comments unless they explain *why*, not *what*

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
