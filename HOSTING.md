# Put League Build Lab on your own website

You get your own address (for example `yourname.github.io/lbl-29pva4mq0w` or `lbl-29pva4mq0w.netlify.app`). Nothing on the page names any other service. Pick **one** of the two ways below.

## Hidden link (already set up)

The site is **unlisted**: only people you send the link to will find it.
- Every page tells Google, Bing and the rest **not to list it** (a `noindex` tag), and `robots.txt` tells their crawlers to stay out.
- Use a **hard-to-guess name** like `lbl-29pva4mq0w` (made just for you) instead of something obvious like `league-build-lab`. Do not post the link anywhere public.
- Be aware: this is a hidden link, **not a password**. Anyone who has the link can open it and pass it on. On free GitHub Pages the repository itself is public, so someone browsing your GitHub profile could find it. If that matters, use a separate GitHub account just for the site, or use Netlify (Way 2), where nothing is public except the site.

---

## Way 1: GitHub Pages (recommended: updates itself every patch)

You need a free GitHub account. This takes about 10 minutes once.

1. Install **GitHub Desktop** from desktop.github.com and sign in with your GitHub account.
2. Unzip **`League_Build_Lab_source.zip`**. You get a folder called `League_Build_Lab`.
3. In GitHub Desktop choose **File → Add local repository…**, pick that `League_Build_Lab` folder, and when it says it is not a repository, click **create a repository**. Name it `lbl-29pva4mq0w` (or any random name, not `league-build-lab`) and click **Create repository**.
4. Click **Publish repository**. **Untick "Keep this code private"** (free GitHub Pages needs a public repository), then click **Publish repository**.
5. Open the repository on github.com (GitHub Desktop: **Repository → View on GitHub**).
6. Go to **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**.
7. Go to the **Actions** tab. If GitHub asks, click **I understand my workflows, go ahead and enable them**. Click **Publish site** on the left, then **Run workflow → Run workflow**.
8. Wait about 2 minutes for the green tick. Your site is at **`https://YOUR-USERNAME.github.io/lbl-29pva4mq0w/`** (also shown under Settings → Pages). Send that link to your friends.

**Updates are automatic.** Every day at 09:33 (Istanbul time) the site updates itself:
- From **Riot's public Data Dragon**: champion stats, brand-new champions, items and all pictures. A new patch shows up on your site the same day.
- From the **League Wiki**: if Riot changes a champion's ability numbers, that champion gets a "re-check pending" warning on screen, so nobody trusts old numbers by mistake.
- All tests run first. If one fails, nothing is published and your site keeps the last working version (you see a red cross on the Actions tab).

The one thing no automatic run can do safely is rewrite an ability formula. When that is needed, a new `League_Build_Lab_source.zip` is posted for you. Unzip it over your folder, then in GitHub Desktop click **Commit to main** and **Push origin**, and the warning disappears.

Want your own domain (like `buildlab.gg`)? Note that a custom domain is easier to guess than a random name. Settings → Pages → **Custom domain**, then follow GitHub's instructions for your domain provider.

---

## Way 2: Netlify Drop (fastest: 2 minutes, but updates are by hand)

1. Unzip **`League_Build_Lab_website.zip`**. You get a folder called `League_Build_Lab_website`.
2. Go to **app.netlify.com/drop** and drag that folder onto the page.
3. Create a free Netlify account when it asks, so the site stays online.
4. Change the address: **Site configuration → Change site name**, for example `lbl-29pva4mq0w` gives `https://lbl-29pva4mq0w.netlify.app`. Pick a random name, not your username.

**Patch updates:** each patch you get a new `League_Build_Lab_website.zip`. Unzip it, open your site in Netlify, go to **Deploys**, and drag the new folder onto the drop area. The address stays the same.

---

## Good to know

- Friends can install it on their phone: open the link, then **Share → Add to Home Screen** (iPhone) or **⋮ → Install app** (Android). It works offline after the first visit.
- **Share experiment** links now point at your own address.
- Saved notebooks live in each person's own browser, so moving to a new address starts with an empty notebook. Use **Share experiment** codes to carry setups over.
