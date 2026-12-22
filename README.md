# pavlomaratheas.github.io

My personal website, built with [Astro](https://astro.build). Every change on `main` is published automatically at <https://pavlomaratheas.github.io>, usually within a couple of minutes.

## Add things from the GitHub website

| I want to… | What to do |
| --- | --- |
| Add slides | Upload the PDF to `talks/`. A name like `2027-03-14-my-talk.pdf` sets the date and title. |
| Give a talk a description | Copy `talks/_template.md`, rename it and fill it in. |
| Add a note | Upload a `.md` file to `notes/`, or copy `notes/_template.md`. |
| Add a project | Add a `.md` file to `projects/`, copying an existing one. |
| Add a paper | Copy `publications/_template.md`. The Publications link then appears in the menu. |
| Change my introduction | Edit `profile.yml`. |
| Change my experience | Edit `experience.yml`. |
| Add news | Edit `news.yml`. |
| Replace my CV | Upload a new `Paolo_Maratheas_CV.pdf` to `public/`. |
| Replace my photo | Replace `src/assets/paolo.jpg`, with a 4:5 portrait. |

To upload: open the folder, choose **Add file**, then **Upload files**, then **Commit changes**.

Files whose name starts with `_` never appear on the website, but anyone can read them here because this repository is public. Never upload patient data, unpublished results or confidential slides.

Notes can contain math: `$x^2$` inside a line, or `$$ … $$` on its own lines.

If something doesn't appear, open the **Actions** tab. A red cross shows what went wrong, and the website stays as it was before.

## Work on it from a computer (optional)

```sh
npm install
npm run dev
```
