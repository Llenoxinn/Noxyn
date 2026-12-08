export interface AppEntry {
  id: string
  name: string
  description: string
  /** Deployed URL. Omit while the app is not deployed. */
  liveUrl?: string
  repoUrl: string
  /** Folder name on the owner's machine, shown as a hint. */
  localFolder?: string
}

/** Add an app by adding one entry here. */
export const APPS: AppEntry[] = [
  {
    id: 'belaude',
    name: 'BELaude',
    description: 'Plan your path to Latin honors at UP: the semester GWA you need.',
    liveUrl: 'https://belaude.vercel.app',
    repoUrl: 'https://github.com/Llenoxinn/BELaude',
  },
  {
    id: 'sylvi',
    name: 'Sylvi',
    description: 'Lay out and print true-size ID photo packages.',
    localFolder: 'ricus',
    repoUrl: 'https://github.com/Llenoxinn/sylvi',
  },
]
