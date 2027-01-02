#!/usr/bin/env python3
"""Fetch every dynamic README card fresh and store it in assets/.
README then points at the local file with ?v=<hash>, so GitHub's image proxy
(camo) re-fetches whenever the card content changes. If a card service is
down or sends an error card, the previous saved copy is kept."""
import hashlib, json, os, re, sys, time, urllib.request

U = "Ayesha-Ramzan"
NS = "bg_color=35,2E2522,3F3533,5C4A43&title_color=F6D3C6&text_color=FFFFFF&icon_color=E9B49C"
CARDS = {
    "streak": "https://streak-stats.demolab.com/?user=%s&theme=nightowl&background=35,2E2522,3F3533,5C4A43&fire=F6D3C6&ring=E9B49C&sideNums=FFFFFF&sideLabels=F6D3C6&dates=D9C6BC&currStreakNum=FFFFFF&currStreakLabel=F6D3C6&stroke=FFFFFF55&border_radius=16&hide_border=true" % U,
    "trophies": "https://github-profile-trophy-ruddy.vercel.app/?username=%s&row=2&column=6&margin-w=20&margin-h=20&theme=dracula" % U,
    "stats": "https://github-readme-stats-xi-seven-23.vercel.app/api?username=%s&count_private=true&show_icons=true&theme=nightowl&%s&ring_color=E9B49C&border_radius=16&hide_border=true&rank_icon=github&hide=prs,issues,contribs&show=reviews,prs_merged,prs_merged_percentage" % (U, NS),
    "pin-jarvis": "https://github-readme-stats-xi-seven-23.vercel.app/api/pin/?username=%s&repo=Jarvis-AI-COO&theme=nightowl&show_owner=true&%s&border_radius=16&hide_border=true" % (U, NS),
    "repo-contrib": "https://github-repository-contribution-stat-green.vercel.app/api?username=%s&limit=2&theme=nightowl&show_owner=true&combine_all_yearly_contributions=false&%s&hide_border=true&border_radius=16" % (U, NS),
    "activity": "https://github-readme-activity-graph.vercel.app/graph?username=%s&bg_color=3F3533&color=FFF8F2&line=E9B49C&point=F6D3C6&area=true&area_color=C98A72&hide_border=true&radius=16" % U,
}



def total_commits():
    """Public commits + private contributions (GitHub only exposes the private
    ones as one count). The stats service shows public commits only."""
    q = '{user(login:"%s"){contributionsCollection{totalCommitContributions restrictedContributionsCount}}}' % U
    req = urllib.request.Request("https://api.github.com/graphql", data=json.dumps({"query": q}).encode(),
                                 headers={"Authorization": "bearer " + os.environ["GITHUB_TOKEN"], "User-Agent": "readme-card-refresh"})
    c = json.load(urllib.request.urlopen(req, timeout=30))["data"]["user"]["contributionsCollection"]
    return c["totalCommitContributions"] + c["restrictedContributionsCount"]


def patch_stats(data):
    try:
        n = total_commits()
    except Exception as e:
        print(f"WARN commits: {e} (showing public only)", file=sys.stderr)
        return data
    s = data.decode()
    s = re.sub(r'(data-testid="commits"\s*>)[^<]*<', rf"\g<1>{n:,}<", s)
    s = re.sub(r"(Total Commits\s*\(last year\)\s*:\s*)[\d,.k]+", rf"\g<1>{n:,}", s)
    return s.encode()


readme = open("README.md").read()
for name, url in CARDS.items():
    path = f"assets/{name}.svg"
    try:
        req = urllib.request.Request(f"{url}&_={int(time.time())}", headers={"User-Agent": "readme-card-refresh"})
        data = urllib.request.urlopen(req, timeout=40).read()
        if b"<svg" not in data[:2000]:
            raise ValueError("not an svg")
        # these services report failures as an SVG with HTTP 200
        if b"Something went wrong" in data or b"Can't fetch" in data:
            raise ValueError("service returned an error card")
        if name == "stats":
            data = patch_stats(data)
        open(path, "wb").write(data)
    except Exception as e:
        print(f"WARN {name}: {e} (keeping old copy)", file=sys.stderr)
    try:
        h = hashlib.sha1(open(path, "rb").read()).hexdigest()[:8]
    except FileNotFoundError:
        continue
    # first run: swap the remote URL for the local file; later runs: bump hash
    readme = readme.replace(url, f"{path}?v={h}")
    readme = re.sub(rf"assets/{name}\.svg(\?v=[A-Za-z0-9]+)?", f"{path}?v={h}", readme)
open("README.md", "w").write(readme)
