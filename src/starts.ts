// The ways to start a project from nothing (docs/adr/0014). Each command was run before it was written here: run it again when you change it.
// People paste a block at once, so no command in it may ask a question.
// `warning` is what the person should know before the deploy step, such as that it is new.
export interface Start {
  id: string; name: string; about: string;
  create: string; address: string; push: string;
  after: string; warning?: string;
  /** A small finished app on GitHub, for a person who would rather change one than begin empty. */
  example?: string;
}

// The same for each, whatever the tool did about git. A computer without a name in git stops at `commit`, and git says what to type.
const PUSH = 'git init -b main\ngit add .\ngit commit --allow-empty -m "First version"\ngh repo create my-app --public --source . --push';

export const STARTS: Start[] = [
  {
    id: 'react', name: 'React', about: 'A website or an app that runs in the browser. Made with Vite and TypeScript.',
    create: 'npm create vite@latest my-app -- --template react-ts --no-interactive\ncd my-app\nnpm install\nnpm run dev', address: 'http://localhost:5173',
    push: PUSH,
    after: 'Ship builds it and keeps the finished files, so it does not sleep.',
  },
  {
    id: 'next', name: 'Next.js', about: 'React with a server, for pages that need data, sign-in or a secret key.',
    create: 'npx create-next-app@latest my-app --yes\ncd my-app\nnpm run dev', address: 'http://localhost:3000',
    push: PUSH,
    example: 'flisk-sh/flisk-template-next-app',
    after: 'Its server sleeps 30 minutes after a deploy. The next visit wakes it, which takes a few minutes.',
  },
  {
    id: 'api', name: 'React + API', about: 'A website and its server, started together. Made with Flisk CLI. It needs Bun, and no Docker.',
    create: 'npx @flisk-sh/flisk create my-app --yes\ncd my-app\nbun install\nnpx @flisk-sh/flisk up', address: 'http://localhost:3000',
    push: PUSH,
    example: 'flisk-sh/flisk-template-bati',
    after: 'Both parts get one address. They sleep 30 minutes after a deploy. The next visit wakes them, which takes a few minutes. Data that the app keeps itself is lost when it sleeps.',
    warning: 'Deploying the two parts together is new, and we have not tried it on a live computer yet. If it fails, Ship shows the reason.',
  },
];

/** Finished examples in other frameworks. */
export const OTHERS = [
  { name: 'Vue', repo: 'flisk-sh/flisk-template-vue' },
  { name: 'Angular', repo: 'flisk-sh/flisk-template-analog' },
  { name: 'AdonisJS', repo: 'flisk-sh/flisk-template-adonisjs' },
];

export const startOf = (id: string | null): Start => STARTS.find((s) => s.id === id) ?? STARTS[0]!;
