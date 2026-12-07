# Operations

Every operation of the Picaflick node: its resource and value (as they appear in a workflow's JSON), its name and action (as n8n shows them), and the API routes it calls, as method and path. A route after "reads" is one the operation reads before it writes.

The operations table in the README, which adds each route's scope from the API spec, and the output schemas in `nodes/Picaflick/__schema__/` are generated from this table (`npm run gen:readme`, `npm run gen:schemas`). The tests hold the node's operations to it, so an operation is added or changed here first.

| Resource | Value | Name | Action | Routes |
|---|---|---|---|---|
| `catalog` | `search` | Search | Search for movies, shows, and people | `GET /search` |
| `catalog` | `lookUpId` | Look Up ID | Look up an IMDb, TMDB, TVDB, or Picaflick ID | `GET /ids/{id}` |
| `catalog` | `getGenres` | Get Genres | Get the genres you can search by | `GET /genres` |
| `movie` | `get` | Get | Get a movie | `GET /movies/{movie_id}` |
| `movie` | `getCredits` | Get Credits | Get a movie's credits | `GET /movies/{movie_id}/credits` |
| `movie` | `getImages` | Get Images | Get a movie's images | `GET /movies/{movie_id}/images` |
| `movie` | `getReviewActivity` | Get Review Activity | Get the reviews of a movie | `GET /movies/{movie_id}/review-activity` |
| `movie` | `getSocialActivity` | Get Social Activity | Get what you and your friends did with a movie | `GET /movies/{movie_id}/social-activity` |
| `movie` | `getSimilar` | Get Similar | Get movies similar to a movie | `GET /movies/{movie_id}/similar` |
| `movie` | `getVideos` | Get Videos | Get a movie's videos | `GET /movies/{movie_id}/videos` |
| `movie` | `getWhereToWatch` | Get Where to Watch | Get where a movie streams | `GET /movies/{movie_id}/where-to-watch` |
| `show` | `get` | Get | Get a show | `GET /shows/{show_id}` |
| `show` | `getCredits` | Get Credits | Get a show's credits | `GET /shows/{show_id}/credits` |
| `show` | `getEpisode` | Get Episode | Get an episode of a show | `GET /shows/{show_id}/seasons/{season_number}/episodes/{episode_number}` |
| `show` | `getEpisodes` | Get Episodes | Get a show's episodes | `GET /shows/{show_id}/episodes` |
| `show` | `getImages` | Get Images | Get a show's images | `GET /shows/{show_id}/images` |
| `show` | `getReviewActivity` | Get Review Activity | Get the reviews of a show | `GET /shows/{show_id}/review-activity` |
| `show` | `getSocialActivity` | Get Social Activity | Get what you and your friends did with a show | `GET /shows/{show_id}/social-activity` |
| `show` | `getSeason` | Get Season | Get a season of a show | `GET /shows/{show_id}/seasons/{season_number}` |
| `show` | `getSeasons` | Get Seasons | Get a show's seasons | `GET /shows/{show_id}/seasons` |
| `show` | `getSimilar` | Get Similar | Get shows similar to a show | `GET /shows/{show_id}/similar` |
| `show` | `getVideos` | Get Videos | Get a show's videos | `GET /shows/{show_id}/videos` |
| `show` | `getWhereToWatch` | Get Where to Watch | Get where a show streams | `GET /shows/{show_id}/where-to-watch` |
| `season` | `get` | Get | Get a season | `GET /seasons/{season_id}` |
| `season` | `getReviewActivity` | Get Review Activity | Get the reviews of a season | `GET /seasons/{season_id}/review-activity` |
| `season` | `getSocialActivity` | Get Social Activity | Get what you and your friends did with a season | `GET /seasons/{season_id}/social-activity` |
| `episode` | `get` | Get | Get an episode | `GET /episodes/{episode_id}` |
| `episode` | `getReviewActivity` | Get Review Activity | Get the reviews of an episode | `GET /episodes/{episode_id}/review-activity` |
| `episode` | `getSocialActivity` | Get Social Activity | Get what you and your friends did with an episode | `GET /episodes/{episode_id}/social-activity` |
| `person` | `get` | Get | Get a person | `GET /people/{person_id}` |
| `person` | `getCredits` | Get Credits | Get a person's credits | `GET /people/{person_id}/credits` |
| `watch` | `create` | Create | Log a watch of a movie, show, season, or episode | `POST /watches` |
| `watch` | `createMany` | Create Many | Log many episode watches at once | `POST /watches/batch` |
| `watch` | `delete` | Delete | Delete a watch | `DELETE /watches/{watch_id}` |
| `watch` | `get` | Get | Get a watch | `GET /watches/{watch_id}` |
| `watch` | `getAll` | Get Many | Get many watches from a user's history | `GET /users/{user_id}/watches` |
| `watch` | `getReviewComments` | Get Review Comments | Get the comments on a watch's review | `GET /watches/{watch_id}/participants/{user_id}/comments` |
| `watch` | `markSeasonWatched` | Mark Season Watched | Mark a season watched | `POST /seasons/{season_id}/mark-watched` |
| `watch` | `markShowWatched` | Mark Show Watched | Mark a show watched | `POST /shows/{show_id}/mark-watched` |
| `watch` | `moveToRun` | Move to Run | Move an episode watch to another run of its show | `PATCH /watches/{watch_id}` |
| `watch` | `update` | Update | Update a watch | `PATCH /watches/{watch_id}` |
| `watchlist` | `getAll` | Get Many | Get many watchlist entries | `GET /users/{user_id}/watchlist` |
| `watchlist` | `getShared` | Get Shared | Get the watchlist titles you share with friends | `GET /watchlists/shared` |
| `watchlist` | `remove` | Remove | Remove a movie or show from your watchlist | `DELETE /users/{user_id}/watchlist/{content_id}` |
| `watchlist` | `restore` | Restore | Restore a movie or show to your watchlist | `POST /users/{user_id}/watchlist/{content_id}/restore` |
| `watchlist` | `upsert` | Create or Update | Create or update a watchlist entry for a movie or show | `PUT /users/{user_id}/watchlist/{content_id}` |
| `showProgress` | `addRun` | Add Run | Add a past run of a show | `POST /users/{user_id}/shows/{show_id}/runs` |
| `showProgress` | `deleteRun` | Delete Run | Delete a run of a show | `DELETE /users/{user_id}/shows/{show_id}/runs/{run_id}` |
| `showProgress` | `get` | Get | Get a user's progress on a show | `GET /users/{user_id}/shows/{show_id}` |
| `showProgress` | `getAll` | Get Many | Get many of a user's shows and their progress | `GET /users/{user_id}/shows` |
| `showProgress` | `getRatings` | Get Ratings | Get a user's ratings of a show | `GET /users/{user_id}/shows/{show_id}/ratings` |
| `showProgress` | `getRuns` | Get Runs | Get a user's runs of a show | `GET /users/{user_id}/shows/{show_id}/runs` |
| `showProgress` | `startRewatch` | Start Over | Start a show over | `POST /users/{user_id}/shows/{show_id}/runs` |
| `showProgress` | `update` | Update | Update the follow level of your progress on a show | `PATCH /users/{user_id}/shows/{show_id}` |
| `showProgress` | `updateRewatch` | Update Run | Stop, resume, or switch a run of a show | `PATCH /users/{user_id}/shows/{show_id}/runs/{run_id}` |
| `list` | `create` | Create | Create a list | `POST /lists` |
| `list` | `delete` | Delete | Delete a list | `DELETE /lists/{list_id}` |
| `list` | `get` | Get | Get a list | `GET /lists/{list_id}` |
| `list` | `getAll` | Get Many | Get many lists | `GET /lists`, `GET /users/{user_id}/lists` |
| `list` | `getLastChange` | Get Last Change | Get when a list last changed | `GET /lists/{list_id}/version` |
| `list` | `getMembers` | Get Members | Get the members of a list | `GET /lists/{list_id}/members` |
| `list` | `update` | Update | Update a list | `PATCH /lists/{list_id}` |
| `listItem` | `add` | Add | Add a movie, person, or text to a list | `POST /lists/{list_id}/items` |
| `listItem` | `delete` | Delete | Delete a list item | `DELETE /lists/{list_id}/items/{item_id}` |
| `listItem` | `getAll` | Get Many | Get many list items | `GET /lists/{list_id}/items` |
| `listItem` | `reorder` | Reorder | Reorder the items of a list | `PUT /lists/{list_id}/item-order` |
| `listItem` | `update` | Update | Update a list item | `PATCH /lists/{list_id}/items/{item_id}` |
| `user` | `get` | Get | Get a user | `GET /users/me`, `GET /users/{user_id}` |
| `user` | `getFriends` | Get Friends | Get a user's friends | `GET /users/{user_id}/friends` |
| `settings` | `get` | Get | Get your settings | `GET /users/me/settings` |
| `settings` | `getStreamingServices` | Get Streaming Services | Get your streaming services | `GET /users/me/settings/streaming-services` |
| `settings` | `update` | Update | Update your display settings | `PATCH /users/me/settings` |
| `settings` | `updateStreamingServices` | Update Streaming Services | Replace your streaming services | `PUT /users/me/settings/streaming-services`; reads `GET /users/me/settings/streaming-services` |
| `streamingService` | `getAll` | Get Many | Get many streaming services | `GET /streaming-services` |
