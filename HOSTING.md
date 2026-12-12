# Put League Build Lab on your own website

You get your own address (for example `yourname.github.io/league-build-lab` or `yourname.netlify.app`). Nothing on the page names any other service. Pick **one** of the two ways below.

---

## Way 1: GitHub Pages (recommended: updates itself every patch)

You need a free GitHub account. This takes about 10 minutes once.

1. Install **GitHub Desktop** from desktop.github.com and sign in with your GitHub account.
2. Unzip **`League_Build_Lab_source.zip`**. You get a folder called `League_Build_Lab`.
3. In GitHub Desktop choose **File → Add local repository…**, pick that `League_Build_Lab` folder, and when it says it is not a repository, click **create a repository**. Name it `league-build-lab` and click **Create repository**.
4. Click **Publish repository**. **Untick "Keep this code private"** (free GitHub Pages needs a public repository), then click **Publish repository**.
5. Open the repository on github.com (GitHub Desktop: **Repository → View on GitHub**).
6. Go to **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**.
7. Go to the **Actions** tab. If GitHub asks, click **I understand my workflows, go ahead and enable them**. Click **Publish site** on the left, then **Run workflow → Run workflow**.
8. Wait about 2 minutes for the green tick. Your site is at **`https://YOUR-USERNAME.github.io/league-build-lab/`** (also shown under Settings → Pages). Send that link to your friends.

**Patch updates:** every Thursday at 09:33 (Istanbul time) the same workflow downloads the newest patch data from Riot (champion stats, new champions, items, pictures), runs all the tests, and republishes. If a test fails, it publishes nothing and your site keeps the last working version; you will see a red cross on the Actions tab. You can also press **Run workflow** any time.

What the automatic run cannot do is read the patch notes and change ability formulas. When a patch changes a champion's numbers, you get an updated `League_Build_Lab_source.zip`; unzip it over your folder, then in GitHub Desktop click **Commit to main** and **Push origin**. The site republishes by itself.

Want your own domain (like `buildlab.gg`)? Settings → Pages → **Custom domain**, then follow GitHub's instructions for your domain provider.

---

## Way 2: Netlify Drop (fastest: 2 minutes, but updates are by hand)

1. Unzip **`League_Build_Lab_website.zip`**. You get a folder called `League_Build_Lab_website`.
2. Go to **app.netlify.com/drop** and drag that folder onto the page.
3. Create a free Netlify account when it asks, so the site stays online.
4. Change the address: **Site configuration → Change site name**, for example `fluffy-build-lab` gives `https://fluffy-build-lab.netlify.app`.

**Patch updates:** each patch you get a new `League_Build_Lab_website.zip`. Unzip it, open your site in Netlify, go to **Deploys**, and drag the new folder onto the drop area. The address stays the same.

---

## Good to know

- Friends can install it on their phone: open the link, then **Share → Add to Home Screen** (iPhone) or **⋮ → Install app** (Android). It works offline after the first visit.
- **Share experiment** links now point at your own address.
- Saved notebooks live in each person's own browser, so moving to a new address starts with an empty notebook. Use **Share experiment** codes to carry setups over.
