# Sudu

Sudu helps students with limited kitchen access plan a week of lunches and dinners. It compares buying, cooking, and mixing within a cash budget.

## Run

Requires Node.js 22.18 or later. The release archive includes a built copy, so you can run it straight away.

```powershell
npm start
```

Open http://localhost:4173. For source edits, install dependencies once, then rebuild.

```powershell
npm install
npm run dev
npm test
```

Deploy the contents of `dist/` to any static HTTPS host. On Cloudflare Pages, set the build command to `npm run build` and output directory to `dist`. The first online visit prepares the app and catalogue for offline use. The plan lives in that browser’s IndexedDB storage.

After the initial download, you can reopen Sudu, compare plans, change meals and drinks, and log purchases offline. Sudu refreshes the catalogue when it reconnects. Generating a new AI draft requires an online AI server.

## AI weekly plans

Fill in the project-root `.env` file, next to `package.json`. Set `AI_BASE_URL` to your router's Chat Completions base URL, such as `https://your-router.example/v1`. Set `AI_MODEL` to the router's model ID and `AI_API_KEY` to its API key. Restart `npm start` after changing these values. The key stays in the Node server. This AI endpoint is for the local Sudu server. The static build supports the regular planner.

Enable **Use AI meal suggestions** in Plan settings, save your weekly budget, and open Compare online to get a draft for the current Malaysian week. Review the draft and choose **Use this plan** to apply it. Sudu reuses a saved draft for the rest of the week and checks costs, stall availability, equipment, and pantry quantities. You can enter items you already have, such as three packs of Maggi, in Plan settings. Reconfirm the opt-in if you selected it before data sharing was enabled.

## Publishing the campus menus

Every fresh install starts with the same campus menus. The team publishes them through `public/catalogue.json`; there is no admin login or server database. In **Menus → My meals**, students can add their own dish under a campus stall or another shop and set their own prices without changing the shared catalogue.

The bundled catalogue uses sample stalls and prices. Start by checking prices, hours, and availability at 2–3 real stalls near UiTM Shah Alam.

- Add each shop once under `stalls`. Add its menu items under `dishes`, with each dish's `stall` set to that shop's `id`. Prices are integer sen: RM6.50 is `650`. Days are zero-based from Monday. `slots` identifies lunch and dinner service.
- Each `availability` row overrides a dish for a specific date in Malaysia time. Status is `available`, `sold-out`, or `closed`. The `checked` field is the date the information was confirmed.
- For nasi campur, add a `nasiCampur` list to a participating stall. Give each portion a stable `id` within that stall, a `name`, and a `price` in sen. The builder uses the stall's scheduled days and mealtimes.
- Update `version` for published changes. Set `sample` to false once the public stall entries and prices are verified. Keep stable IDs across releases.
- Ingredients specify prices and pack quantities. Recipe quantities use the associated ingredient’s unit.
- The build validates the catalogue. Rebuild and redeploy when the team updates it.

## Pilot

Use one student with no cooking equipment and one with basic equipment. Have each plan a real lunch or dinner and record what happened. Test a partial grocery purchase, then swap a future meal. The purchase should remain counted once and the shopping list should reflect any packs still needed.

## Project structure

- `src/planner.ts` handles meal eligibility, pack costing, plan comparison, and cash shortfalls. The minimum cash calculation is exact for the available catalogue. Preference ranking uses a bounded search.
- `src/storage.ts` stores each week and its purchase history on the student’s device.
- `public/catalogue.json` is the shared data source. `public/meals/` contains generated food photos used as illustrations.
