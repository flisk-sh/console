# Privacy

What platform.flisk.si keeps, and who it talks to. A person can check a site without signing in.

## When you check a site

The address you type goes to our server, which opens that page, and to other Flisk services: Citable, Link Preview and Email Domain Score for a website, and README Score, Actions Pin Check, Still Supported and Ranker for a repository. The result is kept for 5 minutes, so the next person who checks the same site gets it faster. We count checks for each network address for one minute, to stop abuse.

## When you sign in

You sign in at login.flisk.si with GitHub. We get your GitHub name and number. We do not get your email, password or a GitHub token.

We store your projects: a name, a website address, a repository name, its links, the date you added it, and when we last saw the Flisk Analytics tag in the website. They are stored under your GitHub number, and only you can read them.

When you open a project, we ask Ship whether its repository is online, in your name. When you press Deploy or Stop, we tell Ship to do it. When you open the log of a deploy, Ship's log passes through our server to your browser. Ship keeps its own record of your apps. We keep no copy.

The Chat screen shows Flisk Chat in a window. It gets the name, the website and the repository of the project you opened, so its answers can be about them, and nothing else from us. What you write there goes to Flisk Chat, under its own sign-in.

Three more services are asked in your name, when you open a project or their own screen: the project page shows one number of each. AI and keys asks Flisk Inference for the names of your keys and how much they are used. Visitors asks Flisk Analytics for the numbers of your website. Computers asks Fleet which computers it started for you. When you press a button there, that service makes or revokes a key, or stops a computer. A new key passes through our server once, to your browser. We keep and log none of this.

**Delete my data** in the account menu removes all of it at once. It does not delete apps on Ship, keys, visitor numbers or computers: those are kept by their own services.

account.flisk.si can ask this site for a copy of your projects, or to delete them, when you ask for that there. For an hour after a deletion we remember its GitHub number, so that a mistake cannot delete many people at once.

## In your browser

| Name | What it holds |
| --- | --- |
| `__Host-flisk_platform` | A cookie that keeps you signed in for 30 days |
| `__Host-flisk_platform_state` | A cookie that protects the sign-in while it happens, for 10 minutes |
| `platform_mode` | Light, dark or the same as your computer |
| `platform_lang` | The language you chose, English or Ukrainian |
| `platform_sidebar` | How wide the menu is, and if it is folded |

Flisk Analytics counts visits to these pages. It sets no cookies. Your picture comes from github.com when you are signed in.

The typeface, Flisk Sans, loads from GitHub (raw.githubusercontent.com, with its stylesheet from flisk.si), so GitHub receives your IP address.
