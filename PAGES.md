# Animancy Lab on GitHub Pages

You only need a GitHub account and a browser to get started. GitHub runs the build. This upload package contains the source and workflow. Your drawings stay on your device unless you share them separately.

## First launch

1. **Extract the package.** On Windows, right-click Animancy-Pages.zip and select Extract All. Open the extracted folder. You should see index.html, package.json, src, tests, scripts and .github together. Enable View → Show → Hidden items if needed.
2. **Create the repository.** Visit [github.com/new](https://github.com/new). Choose your personal account and name it animancy-lab. For GitHub Free, choose Public only if you are comfortable making the source visible. Select Add README so there is a branch to configure. Create the repository and check that the branch is main. If using an existing repository, use one dedicated to Animancy, back up existing changes and check the branch name before uploading.
3. **Enable Pages.** In the repository select Settings → Pages. Under Build and deployment, set Source to GitHub Actions. The workflow is included, so skip the starter templates. If switching from a live branch-based site, change the setting before uploading the raw TypeScript project.
4. **Upload the source.** Go to Code → Add file → Upload files. Drag the contents of the extracted folder into the browser. Keep subfolders intact. Check that index.html is at the root and that .github/workflows/pages.yml appears in the upload. Do not upload the ZIP or the older standalone Animancy.html. The supplied README replaces the starter README. Choose Commit changes on main. For protected branches, open a pull request and merge after checks pass.
5. **Verify the workflow.** Open Actions → Animancy Lab Pages. Select the newest run. Test and build must pass before Deploy to Pages can publish. The build uses Node 24 and runs TypeScript, Vitest, Vite and a check of the generated JavaScript and CSS paths. Only dist is deployed. GitHub supplies the deployment credentials.
6. **Open the site.** Use the link under Deploy to Pages or Settings → Pages → Visit site. With the suggested name, the usual address is https://YOUR-USERNAME.github.io/animancy-lab/. Use the URL GitHub displays if it differs.
7. **Test the first release.** Draw, duplicate a frame, erase on the copy, undo and play. Download a .animancy project and reopen it. Check the brush outline at two zoom levels.

## Publish subsequent updates

For routine changes, follow the [release workflow](AGENTS.md#release-workflow). The coding assistant commits and pushes tested changes to main by default, then checks GitHub Actions and verifies the published result. Say “keep local” to skip publication or request a pull request for review. Pull requests run checks only. Pushing or merging to main triggers checks and deployment. To repeat a deployment, go to Actions → Animancy Lab Pages → Run workflow and choose main. Keep artwork, keys and personal files out of the repository.

The workflow uses `npm ci` with Node 24. A missing or mismatched lockfile stops deployment. For intentional dependency changes, run `npm install` with Node 24, review the package.json and package-lock.json changes together, then run `npm ci` and `npm run check` before committing.

## If something goes wrong

- **No workflow appears.** In Code, check .github/workflows/pages.yml. If your browser skipped the dot folder, use Add file → Create new file, type that entire path, paste the contents of the included pages.yml and commit. Check Settings → Actions → General if Actions is disabled.
- **Build fails.** Open the first red step and copy the first concrete error. Keep the checks enabled. Fix the cause on a branch, then merge. A failed build cannot replace a working deployment.
- **Deploy fails or returns 404.** Confirm Pages uses GitHub Actions, the run is on main, and the github-pages environment permits main. Then rerun from Actions. Use the deployment link, including the repository path.
- **Site loads but an update broke drawing.** Save artwork locally. Revert the merged pull request on GitHub, review the revert and merge it. This triggers a new checked deployment.

[GitHub Pages settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Vite deployment](https://vite.dev/guide/static-deploy) · [Uploading files](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository)
