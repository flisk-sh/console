// The ways to start a project from nothing (docs/adr/0014). Each command was run before it was written here: run it again when you change it.
// People paste a block at once, so no command in it may ask a question.
// `deploys` is false when Ship cannot put the result online yet. The page then says so and offers no deploy step.
export interface Start {
  id: string; name: string; about: string;
  create: string; address: string; push: string;
  deploys: boolean; after: string;
}

// The same for each, whatever the tool did about git. A computer without a name in git stops at `commit`, and git says what to type.
const PUSH = 'git init -b main\ngit add .\ngit commit --allow-empty -m "First version"\ngh repo create my-app --public --source . --push';

export const STARTS: Start[] = [
  {
    id: 'react', name: 'React', about: 'A website or an app that runs in the browser. Made with Vite and TypeScript.',
    create: 'npm create vite@latest my-app -- --template react-ts --no-interactive\ncd my-app\nnpm install\nnpm run dev', address: 'http://localhost:5173',
    push: PUSH,
    deploys: true, after: 'Ship builds it and keeps the finished files, so it does not sleep.',
  },
  {
    id: 'next', name: 'Next.js', about: 'React with a server, for pages that need data, sign-in or a secret key.',
    create: 'npx create-next-app@latest my-app --yes\ncd my-app\nnpm run dev', address: 'http://localhost:3000',
    push: PUSH,
    deploys: true, after: 'Its server sleeps 30 minutes after a deploy and wakes when someone visits.',
  },
  {
    id: 'api', name: 'React + API', about: 'Two parts that start together on your computer. Made with Flisk CLI. It needs Bun, and no Docker.',
    create: 'npx @flisk-sh/flisk create my-app --yes\ncd my-app\nbun install\nnpx @flisk-sh/flisk up', address: 'http://localhost:3000',
    push: PUSH,
    deploys: false, after: 'Flisk Platform cannot put these two parts online together yet. They run on your computer. To go online today, start with React or Next.js.',
  },
];

export const startOf = (id: string | null): Start => STARTS.find((s) => s.id === id) ?? STARTS[0]!;
