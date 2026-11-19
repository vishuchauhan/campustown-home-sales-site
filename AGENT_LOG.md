# Agent log

Add a dated entry each time you work with your AI coding agent, with the newest entry at the bottom. Each entry records what you asked the agent, what it produced, and what you checked or changed. Paste your key prompts in exactly as you typed them. Include at least one time the agent got something wrong, and how you caught it.

Copy this outline for each entry:

```markdown
## YYYY-MM-DD: What you worked on

- **Asked:** "Paste your prompt here."
- **Agent produced:** What it made or changed.
- **Checked or changed:** How you checked it, and what you fixed.
```

## 2026-11-19: Building the first page from the dataset

- **Asked:** "I am planing to use claude code, my claude is connected to my github ... tell me what to do now" (I attached the assignment instructions, screenshots of my repository, and the README outline.)
- **Agent produced:** Claude tried to connect to my repository directly, but that access was denied. It read the template's data description sheet and wrote a single `index.html` instead. The page loads `data/college_town_home_sales.csv` in the browser, removes sales under $10,000 or over $5M, and shows headline numbers, a bar chart by town, a chart of price by distance to campus, and a sortable city table, with a section explaining how each figure is defined.
- **Checked or changed:** I uploaded `index.html` through GitHub's "Add file → Upload files" and committed it to main.

## 2026-11-19: Site not updating

- **Asked:** "why is it not working?"
- **Agent produced:** Claude checked the live URL, saw it was still the "Under construction" placeholder, and listed likely causes: the commit not being finished, the file going to a branch other than main, the publish workflow still running, or a cached page.
- **Checked or changed:** After the Actions run finished, I reloaded the site and the dashboard appeared. I checked the numbers: Pittsboro's median is $876,986, which matches the $876,985.5 shown in the assignment's example once rounded, and the page reports 35,371 of 35,442 rows kept.

## Where the agent got something wrong

- Claude wrote the page without being able to test it on the real CSV, so I had to confirm on the live site that the data loaded and the figures made sense.
- The city table is wider than the page, so the "Median miles to campus" column is cut off and needs a sideways scroll. I caught this by looking at the live site. I'll fix it on a separate branch after Part 1 grades are released, since main must stay unchanged after the deadline.
