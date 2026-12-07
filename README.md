# Picaflick for n8n

`@picaflick/n8n-nodes-picaflick` is an [n8n](https://n8n.io) community node for [Picaflick](https://picaflick.app). Your workflows can use it to search movies, shows, and people, log what you watch, track shows, and change your watchlist, lists, and settings. An AI Agent can use it as a tool too.

## Contents

1. [What it does](#what-it-does)
2. [Before you start](#before-you-start)
3. [Install](#install)
4. [Picking a credential](#picking-a-credential)
5. [Connecting with OAuth2](#connecting-with-oauth2)
6. [Connecting with an access token](#connecting-with-an-access-token)
7. [Your first workflow](#your-first-workflow)
8. [Operations](#operations)
9. [How the node behaves](#how-the-node-behaves)
10. [Reordering a list](#reordering-a-list)
11. [Troubleshooting](#troubleshooting)
12. [Compatibility](#compatibility)
13. [Links](#links)

## What it does

The node has one step type, **Picaflick**, with 66 operations across 14 resources: Movie, Show, Watch, Watchlist, Catalog, List, List Item, Show Progress, Season, Episode, Person, User, Settings, and Streaming Service. Each step calls the [Picaflick API](https://picaflick.app/docs/api) for you, as the account you connect.

![The Picaflick node's actions in n8n's nodes panel, grouped by resource, starting with Get a movie and Get a movie's credits](docs/images/node-actions.png)

## Before you start

You need:

- A Picaflick account with Picaflick Plus. The API is part of Plus. Without it, every step fails with `plus_required`, and starts working again once Plus is active.
- n8n 2.46.1 or later. Connecting with OAuth2 in one click needs n8n 2.49.0 or later. On older versions, use an access token.

You don't need to know anything about APIs or tokens: the sections below go through each step.

## Install

There are three ways to install the node. Pick the one that matches how you run n8n.

### From the nodes panel (n8n Cloud and self-hosted)

n8n Cloud can install the node only after n8n has verified it. Until then, the node works on self-hosted n8n only, through one of the other two ways below.

1. Open a workflow and select **+** to open the nodes panel.
2. Search for **Picaflick**.
3. Select the Picaflick node, then choose **Install**.

### From Settings (self-hosted)

You need to be the instance owner or an admin to install community nodes.

1. In n8n, open **Settings**, then **Community nodes**.
2. Choose **Install**.
3. Under **npm Package Name**, enter `@picaflick/n8n-nodes-picaflick`.
4. Tick **I understand the risks of installing unverified code from a public source.**
5. Choose **Install**.

![n8n's Install community nodes dialog with @picaflick/n8n-nodes-picaflick in the npm Package Name field](docs/images/community-nodes-install.png)

Community nodes must be turned on for this page to show. They are on by default in self-hosted n8n.

### With npm (Docker images and queue mode)

If your n8n runs in Docker, or in queue mode with separate workers, install the package into n8n's custom nodes folder, `~/.n8n/nodes`, on every n8n instance that runs workflows.

In a running container named `n8n`:

```sh
docker exec -it n8n sh
mkdir -p ~/.n8n/nodes && cd ~/.n8n/nodes
npm install @picaflick/n8n-nodes-picaflick
exit
docker restart n8n
```

To build it into your own image instead:

```dockerfile
FROM docker.n8n.io/n8nio/n8n:2.49.9
USER node
RUN mkdir -p /home/node/.n8n/nodes \
 && cd /home/node/.n8n/nodes \
 && npm install @picaflick/n8n-nodes-picaflick
```

If you mount a host folder over `/home/node/.n8n`, the folder from the image is hidden. In that case, run the `npm install` in the mounted folder's `nodes` directory instead, then restart n8n.

## Picking a credential

The node's **Authentication** option picks one of two credentials:

- **OAuth2** (the default), which connects your Picaflick account in a few clicks.
- **Access Token**, which uses a personal access token you make on picaflick.app.

| Your n8n | Use |
|---|---|
| n8n Cloud | OAuth2 |
| Self-hosted, with its address set to the https address you open it at | OAuth2 |
| Self-hosted on your own computer, opened at `http://localhost:5678` | OAuth2 |
| Self-hosted over plain http on your home network, like `http://192.168.1.20:5678` | Access Token |
| Any n8n older than 2.49 | Access Token |

What counts is the address n8n is set up with, not the one in your browser. n8n uses it to tell Picaflick where to send you back. It comes from `N8N_EDITOR_BASE_URL` or `WEBHOOK_URL`, and without those from `N8N_PROTOCOL`, `N8N_HOST`, and `N8N_PORT`, which default to `http://localhost:5678`. So:

- If you open a self-hosted n8n at an https address, set `N8N_EDITOR_BASE_URL` and `WEBHOOK_URL` to that address (like `https://n8n.example.com/`) and restart n8n before you connect.
- If you open n8n at a plain http address on your network with the default settings, n8n gives Picaflick `http://localhost:5678`. After **Allow**, your browser goes to a localhost page that doesn't open. Use an access token there.
- n8n registers itself with Picaflick again each time you choose **Connect**, using the address it has at that moment. After you change the address and restart n8n, open the credential and choose **Connect** again.

Plain http is refused because Picaflick sends you back to n8n with a one-time code, and anyone on the network could read that code over plain http. Picaflick only sends it to an https address or to your own computer. If n8n's own address is plain http and not localhost, Picaflick refuses n8n's registration with `invalid_redirect_uri`. n8n then shows its own error, titled "OAuth Authorization Error", which reads "There was a problem generating the authorization URL", with "Request failed with status code 400" under it. The Picaflick window opens blank and closes. See [Troubleshooting](#troubleshooting).

### Scopes

A scope is one thing a credential lets n8n do. A write scope includes its read. The two credentials pick scopes in different ways:

- The OAuth2 credential asks for every scope below, and the consent screen shows each one as a switch of its own, named in the **Switch on the consent screen** column. See [The consent screen](#the-consent-screen).
- On the token page, scopes are grouped into areas. Each area is set to **None**, **Read**, or **Read & Write**, and there's a separate **See friends' content** switch. Read & Write includes Read.

| Area | Scope | Switch on the consent screen | What it allows | Steps that need it |
|---|---|---|---|---|
| Movies, shows, people, and search | `catalog:read` | Look up movies, shows, and people | Look up any movie, show, or person, and search. Uses your streaming region on those pages. | Catalog, Movie, Show, Season, Episode, Person, and Streaming Service |
| Watchlist | `watchlist:read` | See your watchlist | See your watchlist. | Watchlist Get Many and Get Shared |
| | `watchlist:write` | Change your watchlist | Add to and remove from your watchlist. | Watchlist Create or Update, Remove, and Restore |
| Watches | `watches:read` | See your watches | See what you have watched, with your ratings and reviews. | Watch and Show Progress reads, and every Get Review Activity |
| | `watches:write` | Log, edit, and delete watches | Log, edit, and delete watches, ratings, and reviews, and track shows. Can name friends you watched with, who are invited as in the app. | Watch and Show Progress changes |
| Lists | `lists:read` | See your lists | See your lists and lists you belong to. | List and List Item reads |
| | `lists:write` | Change your lists | Create, edit, and delete your lists and what is on them. | List and List Item changes, including Reorder |
| Libraries | `library:read`, `library:write` | See your libraries, Change your libraries | See or change your libraries. | None. The node has no library steps. |
| Profile | `profile:read` | See your profile and settings | See your username, profile, and settings. Never your email address. | Settings Get and Get Streaming Services, User Get for yourself, and the access token credential's test |
| | `profile:write` | Change your settings | Change your display and streaming settings. Never your email, sign-in, privacy settings, or account. | Settings Update and Update Streaming Services |
| See friends' content | `friends:read` | See friends' content | See what friends and other people share with you (their watchlists, watches, lists, and profiles), exactly as you see it in the app. | User Get for someone else, User Get Friends, any read of another person's data, and the friends picker in Watched With |

A step that needs a scope the credential doesn't hold fails with `missing_scope`, and the other steps keep working. Without **See friends' content**, another person's data answers `user_not_found`, and the Watched With picker lists nobody. [Operations](#operations) lists the scope of every operation.

## Connecting with OAuth2

1. Add a Picaflick step to a workflow. **Authentication** is already set to **OAuth2**.
2. Under **Credential**, choose **Create new credential**. n8n opens a credential named **Picaflick account**, of the type **Picaflick OAuth2 API**, with **Automatic (recommended)** set up for you.

   ![A new Picaflick OAuth2 API credential in n8n, with the Connect button and the note that one-click connect needs n8n 2.49 or later, with n8n's own address on https or localhost](docs/images/credential-oauth2.png)

3. Choose **Connect**. Picaflick opens in a new window, and asks you to sign in if you aren't already.
4. On the consent screen, leave on the switches for what n8n may do (below), scroll to the end, then choose **Allow**.
5. Picaflick sends you back to n8n, and the credential shows as connected. Picaflick also emails you the first time you connect it.

![Picaflick's consent screen: Connect n8n to Picaflick?, the Web address it sends you back to, the Can change, Other people, and Can see groups with a switch for each permission, all on, and the Deny and Allow buttons](docs/images/consent-screen.png)

![The Picaflick account credential in n8n after Allow, showing Account connected with the Switch account and Disconnect buttons](docs/images/credential-oauth2-connected.png)

n8n renews its access by itself, so you connect once.

### The consent screen

The screen asks "Connect n8n to Picaflick?", with the line "This app has not been reviewed by Picaflick, use caution." under it, since n8n signs itself up with Picaflick when you connect. Next is where you'll be sent back to, which is n8n's own address:

- When n8n's address is https, the screen shows **Web address** with the host alone, without a port, like `n8n.example.com`, and under it "Only continue if you trust n8n.example.com."
- When n8n's address is localhost (the default), the screen shows **On your computer** with `localhost`, and under it "Only continue if you started this app yourself." This works only when your browser runs on the same computer as n8n. Otherwise the page after **Allow** doesn't open (see [Troubleshooting](#troubleshooting)).

Only continue if that address is your own n8n. Then comes "This connects an app through the Picaflick API. It can read your Picaflick data and make changes for you, within the access you pick below."

Below that, each scope n8n asks for is a switch of its own, and every switch is on when the screen opens. n8n asks for every scope, so leaving them all on covers every step the node has. The switches come in three groups:

- **Can change**, under a warning that n8n can change or delete things in your account as if you did it yourself in the app: **Change your watchlist**, **Log, edit, and delete watches**, **Change your lists**, **Change your libraries**, and **Change your settings**.
- **Other people**, under a warning that your friends shared their content with you, not with n8n: **See friends' content**.
- **Can see**: **Look up movies, shows, and people**, **See your watchlist**, **See your watches**, **See your lists**, **See your libraries**, and **See your profile and settings**.

A switch moves only itself, with one rule: a change needs its see. While a change is on, its see switch stays on and says so, like "Stays on while “Change your watchlist” is on." While a see switch is off, its change stays off and says "Turn on “See your watchlist” first." So to leave out a read, turn off its change first.

Turn a switch off and the steps that need its scope fail with `missing_scope`, as the [scopes table](#scopes) shows. Turn off **See friends' content** and n8n sees only your own data: User Get Friends, the Watched With picker, and every read of another person's data then fail. With every switch off, the screen says "Turn on at least one permission to connect, or choose Deny." and **Allow** stays off.

**Allow** also waits until you've scrolled to the end of the page, so you pass every switch before you can allow. Until then the line over **Deny** and **Allow** reads "Scroll to the end to allow." After that it reads "After you allow, you will be sent to n8n.example.com." (or `localhost`). If the whole page fits on your screen, **Allow** works right away.

If you connected n8n before, the screen says "You connected n8n before. What you picked last time is picked again." and opens with the switches you left on last time. To change what n8n may do later, connect the credential again and set the switches on the consent screen. The new choice replaces the old one.

### Disconnecting

Open **API and connected apps** at [picaflick.app/account/api](https://picaflick.app/account/api). Under **Connected apps**, open the menu on n8n's row, choose **Disconnect**, then confirm. n8n loses its access right away, and its Picaflick steps fail until you connect the credential again.

## Connecting with an access token

An access token is a long password that lets n8n act as you, limited to the scopes you pick. Use one when your n8n can't use OAuth2 (see [Picking a credential](#picking-a-credential)).

### Make the token

1. Sign in at picaflick.app and open **API and connected apps** at [picaflick.app/account/api](https://picaflick.app/account/api).
2. Choose **New token**, and give it a **Name**, such as "n8n".
3. Under **What it can do**, pick **Full read and write**, **Read only**, or **Custom**. **Full read and write** is picked and **See friends' content** is on when the form opens, and together they cover every step: User Get Friends, Watched With, and anything that reads another person's data need `friends:read`. **Custom** sets each area to **None**, **Read**, or **Read & Write**, with the scopes for the steps you'll use from the [scopes table](#scopes). Keep **Profile** at **Read** or more, so the token has `profile:read`: n8n tests the token with it. **Full read and write** and **Read only** both include it.
4. Pick when it **Expires**: 30 days, 90 days, 1 year, or never.
5. Choose **Create token**, or **Create token that never expires**. If you last signed in more than 15 minutes ago, Picaflick first emails you a code to enter.
6. Copy the token. The page shows it only once.

![The New token form on picaflick.app: Name set to n8n, What it can do with Full read and write picked, the See friends' content switch, Expires set to 90 days, and Create token](docs/images/token-new-form.png)

Which scopes you need depends on what your workflows do:

| If your workflows use | Tick at least |
|---|---|
| Catalog, Movie, Show, Season, Episode, Person, or Streaming Service | **Movies, shows, people, and search** at **Read** |
| Watch or Show Progress | **Watches** at **Read**, or **Read & Write** to log and change watches |
| Watchlist | **Watchlist** at **Read**, or **Read & Write** to add and remove |
| List or List Item | **Lists** at **Read**, or **Read & Write** to change them |
| User or Settings | **Profile** at **Read**, or **Read & Write** to change settings |
| Anything about another person, or Watched With | **See friends' content** |

### Add it to n8n

1. Add a Picaflick step to a workflow and set **Authentication** to **Access Token**.
2. Under **Credential**, choose **Create new credential**. It's of the type **Picaflick API**.
3. Paste the token into **Access Token**, then choose **Save**.

n8n tests the token when you save it by reading your account, and shows "Connection tested successfully".

![A saved Picaflick API credential in n8n showing Connection tested successfully above the Access Token field](docs/images/credential-token-tested.png)

If the token doesn't have `profile:read`, the test fails with "The token works, but Test needs the profile:read scope, which it lacks. Operations within the scopes it holds still run. Add profile:read to test it." The steps it does have scopes for still run. To get a passing test, make a new token with `profile:read`.

![A Picaflick API credential whose test failed: Couldn't connect with these settings, with the explanation that the token works but Test needs the profile:read scope](docs/images/credential-token-no-profile.png)

A token's scopes don't change after you make it. To add one, make a new token and paste it into the credential. When a token expires, its steps fail with `invalid_token` until you do the same.

## Your first workflow

This workflow reads IMDb IDs from a Google Sheet and adds each movie or show to your Picaflick watchlist. Download it: [`examples/sheet-to-watchlist.json`](examples/sheet-to-watchlist.json).

![The example workflow on the n8n canvas: a manual trigger, Read IMDb IDs (Google Sheets), Look up Picaflick ID, and Add to watchlist](docs/images/first-workflow-canvas.png)

It has three steps after the trigger:

1. **Read IMDb IDs** reads the rows of your sheet. The sheet needs a column named `imdb_id`, with IDs like `tt0133093`.
2. **Look up Picaflick ID** (Catalog, Look Up ID) turns each IMDb ID into a Picaflick ID. Its **ID** is `{{ $json.imdb_id }}`.
3. **Add to watchlist** (Watchlist, Create or Update) adds each title. Its **Title** is set **By ID** to `{{ $json.id }}`, the ID the step before it found, and **Level** is **Watchlist**.

The lookup is there because the watchlist only takes a Picaflick ID with its prefix (`mo_` for a movie, `sh_` for a show). Most other steps take an IMDb ID directly.

![Look up Picaflick ID's settings: Resource Catalog, Operation Look Up ID, and ID set to the expression {{ $json.imdb_id }}](docs/images/first-workflow-look-up.png)

![Add to watchlist's settings: Resource Watchlist, Operation Create or Update, Title By ID set to {{ $json.id }}, and Level Watchlist. On the left, the fields Look Up ID outputs](docs/images/first-workflow-watchlist.png)

To use it:

1. [Install](#install) the Picaflick node first. Without it, n8n imports the Picaflick steps as unknown nodes.
2. In n8n, create a workflow, open the **...** menu at the top, and choose **Import from File**. Pick `sheet-to-watchlist.json`.
3. Open **Read IMDb IDs**, connect your Google account, and pick your spreadsheet and sheet.
4. Open each Picaflick step and pick your Picaflick credential, or create one as in [Connecting with OAuth2](#connecting-with-oauth2).
5. Choose **Execute workflow** at the bottom of the canvas.

Every example is set to the OAuth2 credential. To use an access token instead, open each Picaflick step, set **Authentication** to **Access Token**, and pick your **Picaflick API** credential.

If an ID in the sheet isn't one Picaflick knows, Look Up ID stops the workflow with an error. To skip those rows and carry on, open the step's **Settings** and set **On Error** to **Continue**.

### More examples

Import these the same way, after installing the node. Each one needs a few things set before you run it, listed in its last column.

| Example | What it does | Set before running |
|---|---|---|
| [`form-log-watch.json`](examples/form-log-watch.json) | An n8n form asks for an IMDb ID, a rating, and a date. Look Up ID finds the title, and Watch Create logs it with **Content Type** set to `{{ $json.kind }}`, so movies and shows both work. | Your Picaflick credential on both Picaflick steps. Activate the workflow to use the form's production address. |
| [`season-create-many.json`](examples/season-create-many.json) | Logs every episode of a season at once. Show Get Episodes reads the episodes, a Filter keeps season 1, an Aggregate collects their IDs into one list, and Watch Create Many logs them in one request. | As it comes, it logs all ten episodes of Game of Thrones season 1 (`tt0944947`) to your account. Change **Show** in the first Picaflick step and the season number in **Keep season 1** to your own. |
| [`weekly-friends-email.json`](examples/weekly-friends-email.json) | Every Monday morning, reads your friends (User Get Friends), reads each friend's latest watches (Watch Get Many, with **Include** set to Content for the titles), keeps the last 7 days, and emails you a list with Gmail. | A Gmail credential on **Send the email**, and your own address in place of `you@example.com`. |
| [`copy-new-list-movies.json`](examples/copy-new-list-movies.json) | Every hour, checks when a list last changed (List Get Last Change). If it changed since the last run, it reads the list's items, keeps the movies it hasn't copied before, and adds them to a second list. | The list to watch in **Get last change**, and the list to copy into in **Add to the other list**. |
| [`reorder-list.json`](examples/reorder-list.json) | Sorts a list newest first. [Reordering a list](#reordering-a-list) walks through it. | The list to sort in **Get every item**. |

![The season example on the n8n canvas: Get the show's episodes, Keep season 1, Collect the episode IDs, and Log the episodes](docs/images/season-canvas.png)

The season example could also be one step: Watch **Mark Season Watched** logs every aired episode of a season. Create Many is the one to use when the episodes need their own dates or ratings, or when you only want some of them.

The copy example's two **Remove Duplicates** steps remember what earlier runs saw: the first stops the run when the list hasn't changed, and the second skips movies already copied. So the first run copies every movie on the list, and later runs copy only the new ones.

## Operations

Every operation, with the scope its credential needs. Operations that read another person's data (any **User ID** other than `me`) also need `friends:read`. User Get needs `profile:read` for yourself and `friends:read` for anyone else.

<!-- operations:start (generated by npm run gen:readme; do not edit by hand) -->

| Resource | Operation | What it does | Scope |
|---|---|---|---|
| **Movie** | Get | Get a movie | `catalog:read` |
|  | Get Credits | Get a movie's credits | `catalog:read` |
|  | Get Images | Get a movie's images | `catalog:read` |
|  | Get Review Activity | Get the reviews of a movie | `watches:read` |
|  | Get Similar | Get movies similar to a movie | `catalog:read` |
|  | Get Social Activity | Get what you and your friends did with a movie | `watches:read` |
|  | Get Videos | Get a movie's videos | `catalog:read` |
|  | Get Where to Watch | Get where a movie streams | `catalog:read` |
| **Show** | Get | Get a show | `catalog:read` |
|  | Get Credits | Get a show's credits | `catalog:read` |
|  | Get Episode | Get an episode of a show | `catalog:read` |
|  | Get Episodes | Get a show's episodes | `catalog:read` |
|  | Get Images | Get a show's images | `catalog:read` |
|  | Get Review Activity | Get the reviews of a show | `watches:read` |
|  | Get Season | Get a season of a show | `catalog:read` |
|  | Get Seasons | Get a show's seasons | `catalog:read` |
|  | Get Similar | Get shows similar to a show | `catalog:read` |
|  | Get Social Activity | Get what you and your friends did with a show | `watches:read` |
|  | Get Videos | Get a show's videos | `catalog:read` |
|  | Get Where to Watch | Get where a show streams | `catalog:read` |
| **Watch** | Create | Log a watch of a movie, show, season, or episode | `watches:write` |
|  | Create Many | Log many episode watches at once | `watches:write` |
|  | Delete | Delete a watch | `watches:write` |
|  | Get | Get a watch | `watches:read` |
|  | Get Many | Get many watches from a user's history | `watches:read` |
|  | Get Review Comments | Get the comments on a watch's review | `watches:read` |
|  | Mark Season Watched | Mark a season watched | `watches:write` |
|  | Mark Show Watched | Mark a show watched | `watches:write` |
|  | Move to Run | Move an episode watch to another run of its show | `watches:write` |
|  | Update | Update a watch | `watches:write` |
| **Watchlist** | Create or Update | Create or update a watchlist entry for a movie or show | `watchlist:write` |
|  | Get Many | Get many watchlist entries | `watchlist:read` |
|  | Get Shared | Get the watchlist titles you share with friends | `watchlist:read` |
|  | Remove | Remove a movie or show from your watchlist | `watchlist:write` |
|  | Restore | Restore a movie or show to your watchlist | `watchlist:write` |
| **Catalog** | Search | Search for movies, shows, and people | `catalog:read` |
|  | Look Up ID | Look up an IMDb, TMDB, TVDB, or Picaflick ID | `catalog:read` |
|  | Get Genres | Get the genres you can search by | `catalog:read` |
| **List** | Create | Create a list | `lists:write` |
|  | Delete | Delete a list | `lists:write` |
|  | Get | Get a list | `lists:read` |
|  | Get Last Change | Get when a list last changed | `lists:read` |
|  | Get Many | Get many lists | `lists:read` |
|  | Get Members | Get the members of a list | `lists:read` |
|  | Update | Update a list | `lists:write` |
| **List Item** | Add | Add a movie, person, or text to a list | `lists:write` |
|  | Delete | Delete a list item | `lists:write` |
|  | Get Many | Get many list items | `lists:read` |
|  | Reorder | Reorder the items of a list | `lists:write` |
|  | Update | Update a list item | `lists:write` |
| **Show Progress** | Add Run | Add a past run of a show | `watches:write` |
|  | Delete Run | Delete a run of a show | `watches:write` |
|  | Get | Get a user's progress on a show | `watches:read` |
|  | Get Many | Get many of a user's shows and their progress | `watches:read` |
|  | Get Ratings | Get a user's ratings of a show | `watches:read` |
|  | Get Runs | Get a user's runs of a show | `watches:read` |
|  | Start Over | Start a show over | `watches:write` |
|  | Update | Update the follow level of your progress on a show | `watches:write` |
|  | Update Run | Stop, resume, or switch a run of a show | `watches:write` |
| **Season** | Get | Get a season | `catalog:read` |
|  | Get Review Activity | Get the reviews of a season | `watches:read` |
|  | Get Social Activity | Get what you and your friends did with a season | `watches:read` |
| **Episode** | Get | Get an episode | `catalog:read` |
|  | Get Review Activity | Get the reviews of an episode | `watches:read` |
|  | Get Social Activity | Get what you and your friends did with an episode | `watches:read` |
| **Person** | Get | Get a person | `catalog:read` |
|  | Get Credits | Get a person's credits | `catalog:read` |
| **User** | Get | Get a user | `profile:read` or `friends:read` |
|  | Get Friends | Get a user's friends | `friends:read` |
| **Settings** | Get | Get your settings | `profile:read` |
|  | Get Streaming Services | Get your streaming services | `profile:read` |
|  | Update | Update your display settings | `profile:write` |
|  | Update Streaming Services | Replace your streaming services | `profile:write` |
| **Streaming Service** | Get Many | Get many streaming services | `catalog:read` |

<!-- operations:end -->

Each resource's operation list also ends with **Custom API Call**, which n8n adds to every node whose credentials can sign any request. Choosing it shows n8n's note to use the HTTP Request node instead. In an HTTP Request node, set **Authentication** to **Predefined Credential Type**, pick **Picaflick OAuth2 API** or **Picaflick API**, and call any address under `https://picaflick.app/api/v1`, as listed in the [endpoint reference](https://picaflick.app/docs/api/reference).

## How the node behaves

### IDs, links, and picking from a list

The fields that name a movie, show, season, episode, or person, the watchlist's **Title**, and List Item Add's **Movie or Person** take an ID, or a picaflick.app link:

- **By ID** (the default): an ID in any form the field takes. This is the mode to use with an expression such as `{{ $json.id }}`.
- **By URL**: a picaflick.app link, copied in full from the address bar or the app's Share button. A trailing slash, a query such as `?utm_source=share`, and a fragment are all fine. Each field takes its own kind of link:

| Field | Links it takes |
|---|---|
| Movie | `https://picaflick.app/movie/4kq7x2mp`, or the movie's short link, `https://picaflick.app/4kq7x2mp` |
| Show | `https://picaflick.app/show/4kq7x2mp`, any of the show's season or episode pages (such as `https://picaflick.app/show/4kq7x2mp/season/2/episode/3`), or its short link |
| Person | `https://picaflick.app/person/4kq7x2mp`, or the person's short link |
| Season, Episode | The season's or episode's own short link. Its page's address names the show and the numbers, not the season or episode, so it doesn't work here |
| Watchlist **Title** | A movie or show page, such as `https://picaflick.app/movie/4kq7x2mp`. A short link doesn't say whether it's a movie or a show, so it doesn't work here |
| List Item Add's **Movie or Person** | A movie or person page, or a short link |

The field marks a link to the wrong kind of page, such as a show's page in a **Movie** field, as not valid.

The **List** field has **From List**, where you pick one of your lists, and **By ID**. Lists you joined or that friends share with you are marked "(shared with you)". List Delete and List Update show only the lists you own, since only the owner can change those.

Movie, show, and person fields read every ID form the API reads:

- a Picaflick ID, with or without its prefix (`mo_4kq7x2mp` or `4kq7x2mp`), either of which may start with `pf:`;
- a TMDB number, like `603` or `tmdb:603`;
- an IMDb ID, `tt0133093` for a movie or show and `nm0000206` for a person;
- a TVDB number for a show, like `tvdb:121361`.

Season and episode fields take a Picaflick ID or a TMDB number. The watchlist's **Title** needs a Picaflick ID with its prefix, `mo_` or `sh_`: use Catalog **Look Up ID** to turn any other form into one, as [Your first workflow](#your-first-workflow) does. Look Up ID needs its **Kind** (under **Options**) only for a bare TMDB number, since `603` could be a movie, a show, or a person.

Under many fields is a link starting "Click here to", such as "Click here to understand which IDs work". Each opens the page of the [Picaflick API docs](https://picaflick.app/docs/api) that explains that field.

Workflows that set these fields with an expression keep working whichever mode you pick.

### Fields you rarely need

Settings most people leave alone are inside collapsed collections, so a step shows only what it needs:

- **Options** holds **Region** on Movie Get and Show Get (left empty, it's your own streaming region), **Include** on the secondary reads (Get Credits, Get Images, Get Videos, Get Similar, Get Review Activity, and Show Get Episodes), **Kind** on Look Up ID, and the **Idempotency Key** on writes.
- **Filters** holds **Updated Since** on Show Get Episodes and Watchlist Get Many, and the filters of each list read.
- **Additional Fields** and **Update Fields** hold the optional parts of a write.

On Get Where to Watch, **Region** is a field of its own, since the country is the point of that step.

### What each step outputs

A step that reads a list outputs one item per record, so the next step runs once for each. The rest output one item. A few answers are shaped by the node:

- Watch **Mark Season Watched** and **Mark Show Watched** output their whole answer as one item, with the episodes they logged in `items`. That list is empty when every aired episode was already watched, and the workflow still carries on.
- Every **Delete**, Show Progress **Delete Run**, and Watchlist **Remove** outputs `{ "deleted": true }`.
- Show Progress **Start Over** and **Add Run** output the new run. **Update Run** stops or resumes your current run, or makes another run current (its **Change** is **Stop**, **Resume**, or **Make Current**), and outputs your show progress after the change. **Get Runs** outputs one item per run, the current run first. To move one episode watch or skip to another run, use Watch **Move to Run**, which outputs the watch.

Before a step has run, n8n shows the fields it usually outputs in the next step's input panel (the screenshot in [Your first workflow](#your-first-workflow) shows one), so you can map them right away. That list includes the fields an **Include** group adds. An item only has those fields when you pick the group in **Include**.

### Include

Many reads have an **Include** field that adds groups of related data to each item, such as `genres`, `details`, and `where_to_watch` on Movie Get, or `content` on Watch Get Many, which adds the title of each watch. Leave it empty for the plain record. In an expression, give the group names separated by commas.

### Return All and Limit

List reads have **Return All**. Off, the step reads up to **Limit** records (50 by default, and 10 on Search, which takes at most 15) in one request. On, it reads page after page until it has them all. Search reads at most 15 records a page, the rest 100. Get Similar has Return All on by default, since Picaflick answers it with one page of 20 at most.

### Rate limits

Your access tokens and connected apps share one budget of 100 requests, which refills at 25 a minute. When a step goes over it, Picaflick answers `rate_limited` with how long to wait:

- With **Return All** on, the node waits that long (up to a minute, or 5 seconds when Picaflick doesn't say) and carries on reading.
- Any other step fails with `rate_limited`. To have n8n try again, open the step's **Settings**, turn on **Retry On Fail**, and set **Wait Between Tries** to a few seconds or more.

### Retries and idempotency keys

Eleven writes could log, add, or change something twice if a request were sent twice: Watch Create, Create Many, Mark Season Watched, and Mark Show Watched; Show Progress Start Over, Update Run, Add Run, and Delete Run; Watchlist Restore; List Create; and List Item Add. The node sends each of these with an idempotency key, which tells Picaflick that a repeat is the same request. Picaflick then answers the repeat with the first answer and writes nothing new.

The key is made from the execution, the step, the run, and the item. So:

- **Retry On Fail** sends the same key, and a retry after a timeout never writes twice.
- A new execution, another item, or the next pass of a loop sends a new key, so it writes again, as you'd expect.

To make a write safe to repeat across executions too, set **Options**, then **Idempotency Key**, to something that names it, like `{{ $json.row_number }}` from a sheet. The same value on the same step sends the same key in every execution, so a row that already ran isn't logged twice. Picaflick remembers a key for 24 hours. A value used on two steps, or for two operations, gives two different keys.

### Create Many and the Aggregate node

Watch **Create Many** logs up to 200 episode watches in one request, which saves your rate budget. Its **Items** field takes one JSON list of entries, each with `content_type` set to `episode` and a `content_id`. Entries may also hold `kind` (`watch` or `skip`), `watched_at`, `watched_day_ends_at`, `rating`, `review`, `contains_spoiler`, and `watched_with`. All entries share one kind, and **Run Mode** under **Additional Fields** applies to the whole batch.

n8n passes items one at a time, so put an **Aggregate** node before Create Many to collect them into one list. Then set **Items** with an expression, as the [season example](examples/season-create-many.json) does:

```
{{ $json.id.map(id => ({ content_type: 'episode', content_id: id })) }}
```

The node checks the list before sending it. If Picaflick refuses some entries, nothing is logged, and the error names each one: "The batch was refused: items[1] and items[2] could not be logged", with the reason for each under it.

### Watched With sends invitations

Watch Create, Mark Season Watched, and Mark Show Watched have **Friend Names or IDs** under **Additional Fields**. Each friend you name gets an invitation to join the watch (on Mark Season Watched and Mark Show Watched, to every episode watch logged), just as when you log a watch with friends in the app. A workflow that loops over many rows sends one invitation per row, so try it on one row first. The friend picker needs `friends:read`.

### Update Streaming Services keeps your libraries

Settings **Update Streaming Services** replaces the streaming services in your settings with the ones you give, first choice first. Libraries in your list keep their place: the node reads your current list first, puts the services you gave in the services' places, and adds any extra at the end. That read needs `profile:read`, which `profile:write` includes.

### Errors

When a step fails, n8n shows Picaflick's own message, with the error code and HTTP status under it, like `movie_not_found (HTTP 404)`. Every code has a page under [Errors](https://picaflick.app/docs/api/errors) in the API docs.

![A failed Add to watchlist step: The credential does not hold the watchlist:write scope](docs/images/missing-scope-error.png)

Two errors read differently, so they say what to fix:

- A missing scope names it and says how to get it with your credential. With an access token: "The credential does not hold the watchlist:write scope", and under it "Make a new access token that holds watchlist:write at https://picaflick.app/account/api, and put it in the credential." With OAuth2: "Reconnect the credential and grant the watchlist:write scope", and under it "Connect the credential again, and on the consent screen leave "Change your watchlist" switched on." Each scope names its own switch, from the [scopes table](#scopes), such as "See friends' content" for `friends:read`. The scope named is the one Picaflick says is missing, or when it doesn't say, the one the step's request needs.
- A refused Create Many names the refused entries (see above).

To keep a workflow running past an error, open the step's **Settings** and set **On Error** to **Continue**. The item that failed then holds `{ "error": "<the message>" }`, and you can route it with an If node.

### Using Picaflick with an AI Agent

The node works as a tool for n8n's **AI Agent**. Add it from the agent's **Tool** connection and search for Picaflick.

![An AI Agent on the n8n canvas with two Picaflick tools: Search Picaflick and Add to watchlist](docs/images/ai-agent-canvas.png)

A few things work differently from a normal step:

- Each tool does one operation, fixed when you set up the tool. An agent that should search and then add to the watchlist needs two Picaflick tools, one for Catalog Search and one for Watchlist Create or Update.
- The agent reads the operation's action as the tool's description, such as "Search for movies, shows, and people in Picaflick". To write your own, set **Tool Description** to **Set Manually**.
- The model fills only the fields you hand to it. Next to a field, choose the button that lets the model define it. n8n writes `{{ $fromAI('...') }}` with an empty description. Add one yourself, since the field's own help text doesn't reach the model. For example: `{{ $fromAI('title_id', 'The Picaflick ID of the movie or show, starting with mo_ or sh_, from Search Picaflick', 'string') }}`.
- Fields with a fixed list of options, such as Watch Create's **Content Type** and the watchlist **Level**, have no such button, so they stay as you set them. To let the model choose, switch the field to **Expression** and write a `$fromAI` call yourself, or add one tool per value.

![A Picaflick tool's settings: Tool Description Set Automatically, Watchlist Create or Update, and Title By ID set to a $fromAI expression](docs/images/ai-agent-tool.png)

If you want to talk to your Picaflick account from a chat assistant, such as Claude or ChatGPT, Picaflick's [MCP server](https://picaflick.app/docs/mcp) is a better fit. The assistant gets every tool at once, with descriptions written for a model, and you don't build a workflow.

## Reordering a list

List Item **Reorder** sets the order of a whole list in one request. Its **Item IDs** must name every item on the list, each once, in the new order. If one is missing or extra, Picaflick refuses the request and moves nothing.

So a reorder always starts by reading the whole list. Download [`examples/reorder-list.json`](examples/reorder-list.json), which sorts a list newest first:

![The reorder example on the n8n canvas: Get every item, Sort newest first, Collect the item IDs, and Reorder](docs/images/reorder-canvas.png)

1. **Get every item** is List Item **Get Many** with **Return All** on, so no item is left out. Pick your list in **List**.
2. **Sort newest first** is a **Sort** node on `added_at`, descending. Sort on any field the items have, or write your own order in a Code node.
3. **Collect the item IDs** is an **Aggregate** node on the `id` field, which turns the items into one item holding the list of IDs.
4. **Reorder** is List Item **Reorder**. Its **List** is `{{ $('Get every item').params.listId.value }}`, the same list, and **Item IDs** is `{{ $json.id }}`.

![The Reorder step's notice, "Send every item in the list, in the new order", above the Item IDs field set to {{ $json.id }}](docs/images/reorder-notice.png)

**Item IDs** also takes JSON text, like `["lt_4kq7", "lt_4kq8"]`, or IDs separated by commas.

## Troubleshooting

A step that fails shows Picaflick's message, with the code and status under it, such as `plus_required (HTTP 402)`. Find the code below.

| Code | What you see | What to do |
|---|---|---|
| `invalid_redirect_uri` | After **Connect**, n8n shows "OAuth Authorization Error": "There was a problem generating the authorization URL", with "Request failed with status code 400" under it. The Picaflick window opens blank and closes, and the consent screen never shows. | n8n's own address is plain http and not localhost, so Picaflick refuses to register it. Set `N8N_EDITOR_BASE_URL` and `WEBHOOK_URL` to an https address, restart n8n, then open the credential and choose **Connect** again. Or [use an access token](#connecting-with-an-access-token). |
| No code | After **Allow** on the consent screen, the browser tries to open a page at `http://localhost:5678` and can't. | n8n is set up with its default address, `http://localhost:5678`, but you opened it somewhere else. If you open n8n at an https address, set `N8N_EDITOR_BASE_URL` and `WEBHOOK_URL` to it, restart n8n, then open the credential and choose **Connect** again. On a plain http address, [use an access token](#connecting-with-an-access-token). |
| [`no_token`](https://picaflick.app/docs/api/errors/no_token) | "The request has no `Authorization` header. Send `Authorization: Bearer` followed by a token." | The credential holds no token. Paste your token into **Access Token**, or connect the OAuth2 credential. |
| [`invalid_token`](https://picaflick.app/docs/api/errors/invalid_token) | "The token in `Authorization` is not one this API accepts. Send a live token." | An access token expired, was revoked, or was pasted wrong: make a new one. For OAuth2, the connection ended, for example because you disconnected n8n: connect the credential again. |
| [`plus_required`](https://picaflick.app/docs/api/errors/plus_required) | "This token's account needs Picaflick Plus to use the API. Tokens work again once Plus is active." | Renew Plus. Your token or connection works again as it was. |
| [`missing_scope`](https://picaflick.app/docs/api/errors/missing_scope) | "The credential does not hold the watches:write scope" with an access token, or "Reconnect the credential and grant the watches:write scope" with OAuth2. The scope named is the one the step needs, and the text under it says how to get it with your credential. | Access token: make a new token that holds the scope at picaflick.app/account/api and put it in the credential. OAuth2: connect the credential again, and on the consent screen leave that scope's switch on (the text under the message names it). For `friends:read`, that's **See friends' content**. |
| [`rate_limited`](https://picaflick.app/docs/api/errors/rate_limited) | "Too many requests in a short time. Wait the seconds in `Retry-After`, then retry." | Your tokens and connected apps share one budget of 100 requests, which refills at 25 a minute. **Return All** waits and carries on by itself. For other steps, turn on **Retry On Fail** with a wait, or spread out your runs. |
| [`user_not_found`](https://picaflick.app/docs/api/errors/user_not_found) | "No user with this id shares this with the caller. Check the id." | Reading another person's data needs `friends:read`: turn on **See friends' content**, or make a token with it. The person also has to share that data with you in the app. |
| [`request_in_progress`](https://picaflick.app/docs/api/errors/request_in_progress) | "The first request with this `Idempotency-Key` has not answered yet. Send the same request again later to get its answer." | A retry arrived while the first try was still running. Run it again a little later, and it gets the first try's answer without writing twice. |
| [`idempotency_key_reused`](https://picaflick.app/docs/api/errors/idempotency_key_reused) | "This `Idempotency-Key` was first sent with a different request. Send a new key for each write." | The **Idempotency Key** option gave two different writes the same key within 24 hours. Give each write its own value, or leave the option empty. |
| [`invalid_parameter`](https://picaflick.app/docs/api/errors/invalid_parameter) | HTTP 422. The message names a field Picaflick read but that breaks a rule: out of range, not one of the values it takes, repeated, or in conflict with another field. | Send a value in the range, or one of the values the message gives. Two cases are below. |
| [`invalid_parameter`](https://picaflick.app/docs/api/errors/invalid_parameter) | "`allow_followers` is changed only in the app, never with a personal token. Leave it out to change the display options." The field named is the one refused. | Privacy and review notification settings change only in the app. **Settings Update** offers only the settings n8n can change, so take the field out of the request that sent it, such as a **Custom API Call**. |
| [`invalid_parameter`](https://picaflick.app/docs/api/errors/invalid_parameter) | "`items` must name every item on the list once, and nothing else. Read the list's items for the ids it holds." | **Reorder** needs every item on the list, each once, and moves nothing otherwise. Read them all with List Item **Get Many** and **Return All** on, sort them, then send the whole list, as [Reordering a list](#reordering-a-list) shows. |
| [`malformed_parameter`](https://picaflick.app/docs/api/errors/malformed_parameter) | HTTP 400. The message names a field whose value isn't in its format at all, such as text where a whole number goes. | Check what an expression puts in that field, and send the value in the format the message gives. |
| [`movie_not_found`](https://picaflick.app/docs/api/errors/movie_not_found), [`show_not_found`](https://picaflick.app/docs/api/errors/show_not_found), [`season_not_found`](https://picaflick.app/docs/api/errors/season_not_found), [`episode_not_found`](https://picaflick.app/docs/api/errors/episode_not_found) | "No movie has this id. Check the id, or look the movie up with `GET /v1/search`.", and the same for a show, a season, or an episode. Watch **Create** answers the one for its **Content Type**. | Check the ID, and that it's the kind **Content Type** says. Find a movie or show with Catalog **Search**, and a season or episode with Show **Get Episodes**. |
| [`show_in_progress`](https://picaflick.app/docs/api/errors/show_in_progress) | HTTP 409. "Stop the run before adding this show to your watchlist. A show you're watching is listed under Watching, or Coming back once you're caught up, in Your shows." | Watchlist **Create or Update** and **Restore** refuse a show you're watching or caught up on. Stop the run first with Show Progress **Update Run** (**Change** set to **Stop**), or add the show once you've finished it. |
| [`service_unavailable`](https://picaflick.app/docs/api/errors/service_unavailable) | HTTP 503. "This feature is not available right now. Retry after the seconds in `Retry-After`." | Catalog **Search** answers this when search is switched off or busy. Turn on **Retry On Fail** in the node's settings, or run the workflow again a little later. |
| [`run_not_found`](https://picaflick.app/docs/api/errors/run_not_found) | HTTP 404. The run named isn't one of yours on this show, or you have no current run of it. | Check the run and the show. Show Progress **Get Runs** lists your runs of a show. |
| [`run_not_current`](https://picaflick.app/docs/api/errors/run_not_current) | HTTP 409. **Stop** and **Resume** change only your current run. | Run **Update Run** with **Change** set to **Make Current** on that run first, then stop or resume it. |
| [`run_newer_than_current`](https://picaflick.app/docs/api/errors/run_newer_than_current) | HTTP 409. The run **Add Run** would add starts after your current run's last dated watch. | Make the new run current, or check the dates you gave it. |
| [`status_not_settable`](https://picaflick.app/docs/api/errors/status_not_settable) | HTTP 422. "`status` takes `watching` or `stopped`. A run reads `caught_up` or `finished` once its episodes are logged." | Only a **Custom API Call** can send this. A run is caught up or finished once its episodes are logged, so log them instead. |
| [`too_many_runs`](https://picaflick.app/docs/api/errors/too_many_runs) | HTTP 422. "The caller has 100 runs of this show, the most one show takes. Delete a run before adding another." | Delete a run with Show Progress **Delete Run** before **Start Over** or **Add Run**. |
| [`already_watched`](https://picaflick.app/docs/api/errors/already_watched), [`already_skipped`](https://picaflick.app/docs/api/errors/already_skipped) | HTTP 409. A skip names an episode your current run already holds a watch or a skip of. In **Create Many**, it comes back for each entry inside the refused batch. | Leave that episode out and run the step again. |
| [`invalid_watch_date`](https://picaflick.app/docs/api/errors/invalid_watch_date) | HTTP 422. "`watched_day_ends_at` is outside the day `watched_at` names, or comes without it. Send the end of that day in the caller's time zone." Also sent for a run date after today. | Send **Watched Day Ends At** only with **Watched At**, inside that day, and give a run a date that isn't in the future. |
| [`invalid_rating`](https://picaflick.app/docs/api/errors/invalid_rating) | HTTP 422. "`rating` is out of range. Send a whole number between 1 and 10." | Send a whole number from 1 to 10. |
| [`no_items`](https://picaflick.app/docs/api/errors/no_items), [`too_many_items`](https://picaflick.app/docs/api/errors/too_many_items) | HTTP 422. "`items` is empty. Send at least one item." or "`items` has too many items. Send at most 200." | **Create Many** takes 1 to 200 entries. Check the Aggregate node before it, and split a longer list into batches of 200. |

## Compatibility

| Node version | Tested on n8n | Needs at least |
|---|---|---|
| 0.1.0 | 2.49.9 | 2.46.1 for access tokens, 2.49.0 for one-click OAuth2 |

The node runs on Node.js 24, as n8n 2.49 does. It is tested against the Picaflick API v1.

## Links

- [Picaflick API docs](https://picaflick.app/docs/api), and the [endpoint reference](https://picaflick.app/docs/api/reference)
- [The n8n page on picaflick.app](https://picaflick.app/docs/api/n8n), the short version of this guide
- [Picaflick's MCP server](https://picaflick.app/docs/mcp), for chat assistants
- [Issues](https://github.com/picaflick/n8n-nodes-picaflick/issues), for bugs and requests
- [Changelog](CHANGELOG.md)
- [License](LICENSE.md): MIT
