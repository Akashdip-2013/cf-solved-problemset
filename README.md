# CF Solved Problemset

A static web app (HTML + CSS + JavaScript) that displays **only the Codeforces problems solved by a specific user**, styled like the official Codeforces Problemset UI.

## Features
- **Codeforces Problemset UI**: Two-column layout with Problems table, Filter Problems sidebar, Settings card, and Light/Dark theme toggle.
- **Filter by Tags (AND / OR)**: Choose multiple tags and switch between `AND` (problem must contain all selected tags) and `OR` (problem contains any selected tag).
- **Filter by Rating Range**: Set custom Min–Max rating bounds or use quick rating presets.
- **Advanced Sorting**:
  - Solved Earlier (oldest first) / Solved Recently (newest first)
  - Most / Least Global Solved Count (fetched from `problemset.problems`)
  - Highest / Lowest User Accuracy (`Accepted / Total Attempts` on that problem)
  - Rating (Hardest / Easiest), Attempts, and Problem ID
- **Direct Links & CSV Export**: Every problem links to Codeforces (supports both Contest and Gym problems), every solved date links to the user's first accepted submission, and filtered lists can be exported as CSV.
- **Compare With Your Own CF Handle**: Enter your own handle in the second input box to highlight problems you have already solved with a green box + `✓ Solved` badge, and toggle **Hide problems solved by me** (or filter to only solved/unsolved by you).
- **Shareable URLs**: Append `?handle=dominater069&me=tourist` to your live GitHub Pages URL to load both handles automatically.

## Folder Structure
```text
cf-solved-problemset/
├── index.html
├── style.css
├── app.js
└── README.md
```

## Run Locally
1. Put `index.html`, `style.css`, and `app.js` in the same folder (`cf-solved-problemset`).
2. Open `index.html` directly in your browser (or run `npx serve .` / VS Code **Live Server**).

## Deploy Live on GitHub Pages
1. Create a new public repository on GitHub (e.g., `cf-solved-problemset`).
2. Upload or push `index.html`, `style.css`, `app.js`, and `README.md` to the `main` branch.
3. Go to **Settings → Pages** in your repository.
4. Under **Build and deployment**, select **Deploy from a branch**, choose **`main`** and **`/ (root)`**, and click **Save**.
5. After 1–2 minutes, your site will be live at `https://<your-username>.github.io/cf-solved-problemset/`.
